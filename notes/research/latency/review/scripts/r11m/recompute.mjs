// r11 method review of M43/M43b (stage 98 goal 2): the figures recomputed from the series logs and dumps, written
// independently of reduce-m43.mjs (own parser, own text-by-time reader).
//   node recompute.mjs [--floor MS] [--json]
// Reads ~/.cache/webcockpit-latency/s98/m43-{m,f}-rN.{txt} and m43-*/<block>_rN_<client>_<state>.{json,out}.
// Text by time (r8 F6's principle): for each send after the first, the first output-DOM mark in [send-0.5, send+300);
// rule W = the first commit of the main surface that covers the whole window (x=0,y=0,w>=3000 device px) at or after
// mark+FLOOR (default 3.6 ms); S3 = the first main-surface commit at or after mark+FLOOR that overlaps the output pane
// (>=40 x 30 device px). Both are measured from the send. Also: the write (mark - send), the commit gap after the mark
// (how far the rule's pick is from its floor), and Chromium's own "send -> frame shown" / "send -> commit" lines from
// the .out (per-send marks, the bench's own pairing) as a cross-check of S3.
import fs from 'node:fs';

const ROOT = process.env.HOME + '/.cache/webcockpit-latency/s98/';
const args = process.argv.slice(2);
const FLOOR = args.includes('--floor') ? +args[args.indexOf('--floor') + 1] : 3.6;
const BLOCKS = ['m43-m-r1', 'm43-m-r2', 'm43-m-r3', 'm43-m-r4', 'm43-f-r1', 'm43-f-r2', 'm43-f-r3', 'm43-f-r4', 'm43-f-r5', 'm43-f-r6'];
const FINAL = new Set(['m43-m-r1', 'm43-m-r2', 'm43-m-r3', 'm43-m-r4', 'm43-f-r3', 'm43-f-r4', 'm43-f-r5', 'm43-f-r6']);

const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const i = (s.length - 1) * p; const lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const f1 = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-');

function parseTxt(block) {
  const runs = [];
  let r = null;
  for (const line of fs.readFileSync(`${ROOT}${block}.txt`, 'utf8').split('\n')) {
    let m;
    if ((m = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/))) { r = { block, round: m[2], client: m[3], state: m[4], invalid: [], env: [] }; runs.push(r); continue; }
    if (!r) continue;
    if ((m = line.match(/^# (?:end )?[\d:]+ .*bat=(\S+).*load=([\d.]+)/))) r.env.push({ bat: m[1], load: +m[2] });
    if ((m = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W.*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/))) r.idle = { s: +m[1], W: +m[2], cpu: +m[3], pics: +m[4] };
    if ((m = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W.*client CPU ([\d.]+) %/))) r.sends = { W: +m[2], cpu: +m[3] };
    if ((m = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/))) r.vEnd = JSON.parse(m[1]);
    else if ((m = line.match(/ verify=(\{.*?\})  \{/))) r.vStart = JSON.parse(m[1]);
    if (line.startsWith('# INVALID')) r.invalid.push(line.slice(11, 60));
  }
  return runs;
}

function outLines(file) {
  if (!fs.existsSync(file)) return {};
  const o = {};
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s+(send -> [a-zA-Z -]+?)\s+n\s+(\d+).*median\s+([\d.NaN-]+)\s+p90\s+([\d.NaN-]+)/);
    if (m) o[m[1]] = { n: +m[2], med: +m[3], p90: +m[4] };
  }
  return o;
}

function text(d) {
  const dpr = d.marks.pane?.[4] ?? 2;
  const P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const cm = d.all.filter((c) => String(c[1]) === String(d.main));
  const rects = (c) => c[2].map((s) => { const css = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return css ? v.map((x) => x * dpr) : v; });
  const whole = (rs) => rs.some(([x, y, w]) => x === 0 && y === 0 && w >= 3000);
  const pane = (rs) => P && rs.some(([x, y, w, h]) => Math.min(x + w, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30);
  const res = { W: [], S: [], wr: [], gapW: [], wholeRate: 0 };
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) continue;
    res.wr.push(o - t);
    let w = NaN, s = NaN;
    for (const c of cm) {
      if (c[0] < o + FLOOR) continue;
      if (c[0] > o + 200) break;
      const rs = rects(c);
      if (Number.isNaN(w) && whole(rs)) w = c[0] - t;
      if (Number.isNaN(s) && pane(rs)) s = c[0] - t;
      if (!Number.isNaN(w) && !Number.isNaN(s)) break;
    }
    res.W.push(w); res.S.push(s); res.gapW.push(w - (o - t) - FLOOR);
  }
  const span = (d.end - d.sends[0]) / 1000;
  res.wholeRate = cm.filter((c) => c[0] >= d.sends[0] && whole(rects(c))).length / span;
  return res;
}

const rows = [];
for (const b of BLOCKS) {
  for (const r of parseTxt(b)) {
    const base = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.state}`;
    const d = JSON.parse(fs.readFileSync(base + '.json', 'utf8'));
    const t = text(d);
    const qa = r.vStart?.q?.quiet, qb = r.vEnd?.q?.quiet;
    const sec = qa && qb ? (qb.at - qa.at) / 1000 : NaN;
    rows.push({
      ...r, build: b[4], final: FINAL.has(b), t, out: outLines(base + '.out'),
      clock: r.vEnd?.q?.quietClock ?? null, pulse: r.vEnd?.q?.pulse, fills: r.vEnd?.q?.fills, pulsing: r.vEnd?.q?.pulsing,
      steps: qa && qb ? (qb.steps - qa.steps) / sec : NaN, adopts: qa && qb ? (qb.adopts - qa.adopts) / sec : NaN, tests: qb?.tests, tests0: qa?.tests,
    });
  }
}

if (args.includes('--json')) { console.log(JSON.stringify(rows.map(({ t, ...r }) => ({ ...r, W: q(t.W, 0.5), W90: q(t.W, 0.9), S: q(t.S, 0.5), S90: q(t.S, 0.9), wr: q(t.wr, 0.5) })), null, 1)); process.exit(0); }

console.log(`# r11 recompute, floor ${FLOOR} ms. per run: idle W, CPU %, pictures/s | text by time: n, write, rule W med/p90, S3 med/p90, pick-floor gap med, whole-window commits/s | quiet page: clock, steps+extra /s, tests start->end | chromium .out: frame shown med/p90`);
for (const r of rows) {
  const t = r.t;
  const fs_ = r.out['send -> frame shown'];
  console.log([
    r.block.padEnd(9), (r.final ? '*' : ' '), r.client.padEnd(8), r.state.padEnd(5),
    `| ${f1(r.idle?.W, 2).padStart(6)} W ${f1(r.idle?.cpu).padStart(5)} % ${f1(r.idle?.pics).padStart(6)}/s`,
    `| n${String(t.W.length).padStart(2)} wr ${f1(q(t.wr, 0.5)).padStart(4)} W ${f1(q(t.W, 0.5)).padStart(5)}/${f1(q(t.W, 0.9)).padStart(5)} S3 ${f1(q(t.S, 0.5)).padStart(5)}/${f1(q(t.S, 0.9)).padStart(5)} gap ${f1(q(t.gapW, 0.5)).padStart(4)} whole ${f1(t.wholeRate, 0).padStart(4)}/s`,
    `| ${String(r.clock ?? '-').padEnd(6)} ${Number.isFinite(r.steps) ? f1(r.steps) + '+' + f1(r.adopts) : '-'} t${r.tests0 ?? '-'}->${r.tests ?? '-'}`,
    r.client === 'chromium' && fs_ ? `| shown ${f1(fs_.med)}/${f1(fs_.p90)}` : '',
    `| bat ${[...new Set(r.env.map((e) => e.bat))].join('/')}`,
  ].join(' '));
}

// Final set: per client/state, main vs feat. Run medians (each run's median), and pooled sends (median, p90),
// with the pooled difference's 95 % bootstrap interval (sends resampled within each run).
console.log('\n# final set (m-r1..r4, f-r3..r6): run medians; pooled median / p90; feat - main pooled median [95 % bootstrap]');
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const boot = (runsA, runsB, stat) => {
  const res = [];
  for (let k = 0; k < 2000; k++) {
    const draw = (runs) => runs.flatMap((a) => a.map(() => a[Math.floor(rnd() * a.length)]));
    res.push(stat(draw(runsB)) - stat(draw(runsA)));
  }
  return [q(res, 0.025), q(res, 0.975)];
};
const keys = [...new Set(rows.map((r) => `${r.client} ${r.state}`))].sort();
for (const k of keys) {
  const side = (b) => rows.filter((r) => r.final && r.build === b && `${r.client} ${r.state}` === k);
  const m = side('m'), f = side('f');
  const metric = k.startsWith('chromium') ? 'S' : 'W';
  const pooled = (rs, p) => q(rs.flatMap((r) => r.t[metric]), p);
  const ci = boot(m.map((r) => r.t[metric].filter(Number.isFinite)), f.map((r) => r.t[metric].filter(Number.isFinite)), (a) => q(a, 0.5));
  const ci90 = boot(m.map((r) => r.t[metric].filter(Number.isFinite)), f.map((r) => r.t[metric].filter(Number.isFinite)), (a) => q(a, 0.9));
  const W = (rs) => rs.map((r) => f1(r.idle.W, 2)).join(', ');
  const C = (rs) => rs.map((r) => f1(r.idle.cpu, 0)).join(', ');
  const R = (rs) => rs.map((r) => f1(q(r.t[metric], 0.5))).join(', ');
  console.log(`${k.padEnd(15)} [${metric === 'S' ? 'S3' : 'rule W'}]\n   main: W ${W(m)} | CPU ${C(m)} | text ${R(m)} | pooled ${f1(pooled(m, 0.5))} / ${f1(pooled(m, 0.9))}\n   feat: W ${W(f)} | CPU ${C(f)} | text ${R(f)} | pooled ${f1(pooled(f, 0.5))} / ${f1(pooled(f, 0.9))}\n   diff median ${f1(pooled(f, 0.5) - pooled(m, 0.5))} [${f1(ci[0])}, ${f1(ci[1])}]  p90 ${f1(pooled(f, 0.9) - pooled(m, 0.9))} [${f1(ci90[0])}, ${f1(ci90[1])}]  idle W diff (means) ${f1(f.reduce((s, r) => s + r.idle.W, 0) / f.length - m.reduce((s, r) => s + r.idle.W, 0) / m.length, 2)}`);
}
