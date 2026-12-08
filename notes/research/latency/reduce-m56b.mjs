// M56b (stage 100, review r24 F4): the final series of the resting vignette, reduced. Two builds, the label is
// state.arm (series-100-m56b.sh): arm main (dist-mv100, bench/100-vmain) or feat (dist-fv100, bench/100-vfeat);
// states stand (indoors, day, standing), rest, sleep (the body vignette). The text by time, rule W (Firefox) and S3
// (Chromium), as reduce-m56.mjs (r8 F6): per run the median, p90 and the slow tenth's mean, package W and client CPU
// at rest. The proof per run, from the bench-only worker counters (BENCH95/BENCH100, window.__wcTrial.wx) in the
// verify after the warm-up and at the end: the body module's runs that drew per second between the two, and over the
// last 10 s at rest its rate, its clock per wall second (the breathing's tempo: 1.0 = the 5.5 s breath in real time),
// its page-path share and the rate it asked for; the weather's path at both and the loop's frames by rate.
// The statistic, fixed in advance (r24 F4): per client and state, the mean of the run medians per build, and
// feat − main by r9 (different only if |Δ| ≥ 1 ms and more than either side's spread, max − min of its run medians),
// with the means of p90 and slow tenth, idle W and client CPU beside it.
// Expected (the checks): body at rest 3 Hz on feat in Firefox (both prefs), 12 Hz on main and in Chromium on both;
// sleep 12 Hz on both; stand no body frames; the body's clock 1.0 ± 0.05 per wall second at rest and sleep; Firefox
// on the page path throughout, Chromium rest on the placeholders on both builds.
//   node notes/research/latency/reduce-m56b.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s100, or $M56B_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M56B_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s100') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m56b.mjs m56b-main-r1 m56b-feat-r1 m56b-feat-r2 m56b-main-r2');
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
      const [state, arm = '?'] = h[4].split('.');
      cur = { block: h[1], round: h[2], client: h[3], label: h[4], state, arm, idle: null, invalid: [], verify: null, verify0: null, header: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c && +c[1] > 0) cur.idle = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.sendsCost = { W: +cs[2], cpu: +cs[3], pics: +cs[4] };
    const k = line.match(/ kills (\d+) \(warm-up (\d+), lead (\d+) ms/);
    if (k) cur.header = { kills: +k[1], warm: +k[2], lead: +k[3] };
    const v0 = !line.includes('verify(end)') && line.match(/ verify=(\{.*?\})  /);
    if (v0) try { cur.verify0 = JSON.parse(v0[1]); } catch { /* leave */ }
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.verify = JSON.parse(v[1]); } catch { /* leave */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

/** The slowest tenth's mean. */
const slow = (a) => {
  const s = a.filter(Number.isFinite).sort((x, y) => x - y);
  if (!s.length) return NaN;
  const t = s.slice(Math.floor(s.length * 0.9));
  return t.reduce((x, y) => x + y, 0) / t.length;
};

/** r8 F6: the text by time, rule W and S3 (reduce-m51.mjs), and each send's output mark. */
function textByTime(d) {
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], S = [], wr = [], marks = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); S.push(NaN); marks.push(NaN); continue; }
    wr.push(o - t);
    marks.push(o);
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
  return { write: med(wr), W: med(W), W90: p90(W), Wslow: slow(W), nW: W.filter(Number.isFinite).length, S: med(S), S90: p90(S), Sslow: slow(S), nS: S.filter(Number.isFinite).length, marks };
}

/** The worker's counters at one verify. */
const wx = (v) => v?.trial?.wx ?? null;

/** What the body module did: busy runs/s between the verifies; the end window; the path and the loop's rates. */
function proof(r) {
  const a = wx(r.verify0), b = wx(r.verify);
  if (!b?.x95) return null;
  const A = a?.x95 ?? {}, X = b.x95;
  const dt = Number.isFinite(A.at) && Number.isFinite(X.at) ? (X.at - A.at) / 1000 : NaN;
  const mod = (id) => {
    const x = A.mods?.[id], y = X.mods?.[id];
    if (!y) return { hz: 0, busyHz: 0, clk: NaN, page: NaN, fps: null, win: null };
    const dn = y.busy - (x?.busy ?? 0), dc = y.clk - (x?.clk ?? 0);
    return { busyHz: dt > 0 ? dn / dt : NaN, clk: dt > 0 ? dc / dt : NaN, fps: y.fps, win: y.win };
  };
  const df = b.frames - (a?.frames ?? 0), dp = X.pageFrames - (A.pageFrames ?? 0);
  const byRate = {};
  for (const [k, n] of Object.entries(X.byRate ?? {})) { const d = n - (A.byRate?.[k] ?? 0); if (d > 0) byRate[k] = d; }
  return {
    dt,
    body: mod('body'),
    sky: mod('sky'),
    path0: A.path ?? null,
    path1: X.path ?? null,
    pageShare: df > 0 ? dp / df : NaN,
    byRate,
    trialLS: r.verify?.trialLS ?? null,
    t100: r.verify?.t100 ?? null,
  };
}

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.label}.json`;
    let text = null;
    if (fs.existsSync(file)) {
      try { text = textByTime(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
    }
    rows.push({ ...r, text, proof: proof(r) });
  }
}
const pick = (r) => (r.client === 'chromium' ? [r.text?.S, r.text?.S90, r.text?.Sslow] : [r.text?.W, r.text?.W90, r.text?.Wslow]);
const shares = (o) => { const t = Object.values(o).reduce((x, y) => x + y, 0); return t ? Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => `${k}:${Math.round((n / t) * 100)}%`).join(' ') : '-'; };

console.log('# M56b per run: idle W / CPU % / pictures/s (sends W, CPU) | text (Chromium S3, Firefox rule W): median / p90 / slow tenth (n) | path warm-up→end (page share of the loop\'s frames), loop rate shares | body: busy Hz over the run, its rate asked at the end; the last 10 s at rest: Hz, clock per wall s, page share');
for (const r of rows) {
  const [m, q, s] = pick(r), P = r.proof, w = P?.body.win;
  console.log(
    `${r.block.padEnd(13)} r${r.round} ${r.client.padEnd(8)} ${r.label.padEnd(10)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 5)} % ${fx(r.idle?.pics, 1, 5)}/s (${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 3)} %)`,
    `| ${fx(m)} / ${fx(q)} / ${fx(s)} (${r.client === 'chromium' ? r.text?.nS : r.text?.nW})`,
    P ? `| ${P.path0 ?? '-'}→${P.path1 ?? '-'} (${fx(P.pageShare * 100, 0, 3)} %) ${shares(P.byRate)} | body ${fx(P.body.busyHz, 1, 4)} Hz fps ${P.body.fps ?? '-'}; rest10 ${w ? `${fx(w.hz * w.busy, 1, 4)} Hz clk ${fx(w.clk, 2, 4)} page ${fx(w.page * 100, 0, 3)} %` : '-'}` : '| no proof',
    r.invalid.length ? `| ${r.invalid.length} INVALID` : '',
  );
}

console.log('\n# checks (nothing below this line but the summary: every run as expected)');
const near = (hz, want) => Number.isFinite(hz) && hz >= want * 0.8 && hz <= want * 1.15;
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.label}`, P = r.proof;
  if (r.arm !== 'main' && r.arm !== 'feat') console.log(`${at}: arm ${r.arm}`);
  if (!r.block.includes(`-${r.arm}-`) && !r.block.includes('smoke')) console.log(`${at}: arm ${r.arm} in block ${r.block}`);
  if (r.invalid.length) console.log(`${at}: ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 70)).join('; ')})`);
  const [m] = pick(r), nT = r.client === 'chromium' ? r.text?.nS : r.text?.nW, sends = r.text?.marks?.length ?? 0;
  if (!r.text || r.text.error || !Number.isFinite(m) || !(nT > sends * 0.75)) console.log(`${at}: text ${r.text?.error ?? `n ${nT} of ${sends}`}`);
  if (!P) { console.log(`${at}: no counters (window.__wcTrial.wx)`); continue; }
  if (P.trialLS !== 'wx-seed:1') console.log(`${at}: wc-trial '${P.trialLS}', want 'wx-seed:1'`);
  if (P.t100) console.log(`${at}: window.__wcTrial100 present (a trial build)`);
  const ff = r.client !== 'chromium';
  // Firefox (CPU canvases): the page path at content ≤ 15 Hz; Chromium (GPU) only at ≤ FPS_STILL: not with the body at 12.
  const pageWant = ff ? 'page' : r.state === 'stand' ? 'page' : 'ph';
  if (P.path0 !== pageWant || P.path1 !== pageWant) console.log(`${at}: weather path ${P.path0}→${P.path1}, want ${pageWant}`);
  const w = P.body.win;
  if (r.state === 'rest' || r.state === 'sleep') {
    const want = r.state === 'rest' && r.arm === 'feat' && ff ? 3 : 12;
    if (P.body.fps !== want) console.log(`${at}: body asks ${P.body.fps} at the end, want ${want}`);
    if (!w || !near(w.hz * w.busy, want)) console.log(`${at}: body ${w ? fx(w.hz * w.busy, 1, 0) : '-'} Hz in the last 10 s, want ${want}`);
    if (!w || !(Math.abs(w.clk - 1) <= 0.05)) console.log(`${at}: body clock ${w ? fx(w.clk, 3, 0) : '-'} per wall s in the last 10 s, want 1.0`);
    if (!(Math.abs(P.body.clk - 1) <= 0.05)) console.log(`${at}: body clock ${fx(P.body.clk, 3, 0)} per wall s over the run, want 1.0`);
    if (!near(P.body.busyHz, want) && !(r.state === 'rest' && want === 3 && P.body.busyHz >= 2.4 && P.body.busyHz <= 12)) console.log(`${at}: body ${fx(P.body.busyHz, 1, 0)} Hz over the run, want ${want}`);
    if (ff && !(w?.page >= 0.95)) console.log(`${at}: body on the page path only ${fx((w?.page ?? NaN) * 100, 0, 0)} % at rest`);
  } else if (P.body.busyHz > 0.2 || (w && w.hz * w.busy > 0.2)) console.log(`${at}: body drew ${fx(P.body.busyHz, 1, 0)} Hz in ${r.state}`);
}

console.log('\n# summary per client and state: build | idle W min–max (mean) | CPU % | text median: runs min–max (spread) mean | p90 mean | slow tenth mean; then feat − main (r9; the statistic: the mean of run medians)');
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
const side = (rs) => {
  const m = rs.map((r) => pick(r)[0]).filter(Number.isFinite), q = rs.map((r) => pick(r)[1]).filter(Number.isFinite), s = rs.map((r) => pick(r)[2]).filter(Number.isFinite);
  const W = rs.map((r) => r.idle?.W).filter((x) => Number.isFinite(x) && x > 0), C = rs.map((r) => r.idle?.cpu).filter(Number.isFinite);
  return { n: rs.length, m, W, C, mm: mean(m), pm: mean(q), sm: mean(s), sp: m.length ? Math.max(...m) - Math.min(...m) : NaN };
};
const verdict = (a, b) => {
  const d = b.mm - a.mm;
  return Number.isFinite(d) ? `${fx(d, 1, 0)} (${Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level'}), p90 ${fx(b.pm - a.pm, 1, 0)}, slow tenth ${fx(b.sm - a.sm, 1, 0)}, W ${fx(mean(b.W) - mean(a.W), 2, 0)}, CPU ${fx(mean(b.C) - mean(a.C), 1, 0)}` : '-';
};
const CL = ['firefox', 'firefox0', 'chromium'];
for (const c of [...new Set(rows.map((r) => r.client))].sort((a, b) => CL.indexOf(a) - CL.indexOf(b))) {
  for (const s of ['rest', 'stand', 'sleep']) {
    const arms = {};
    for (const a of ['main', 'feat']) { const rs = rows.filter((r) => r.client === c && r.state === s && r.arm === a); if (rs.length) arms[a] = side(rs); }
    if (!Object.keys(arms).length) continue;
    console.log(`${c} ${s}${c === 'chromium' ? ' (S3)' : ' (W)'}`);
    for (const [a, x] of Object.entries(arms)) console.log(`  ${a.padEnd(4)} n${x.n} ${rng(x.W, 2)} (${fx(mean(x.W), 2, 0)}) W | ${rng(x.C, 0)} % | ${rng(x.m)} (${fx(x.sp, 1, 0)}) ${fx(x.mm, 1, 0)} | ${fx(x.pm, 1, 0)} | ${fx(x.sm, 1, 0)}`);
    if (arms.main && arms.feat) console.log(`  feat − main: ${verdict(arms.main, arms.feat)}`);
  }
}
