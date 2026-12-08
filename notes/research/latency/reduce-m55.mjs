// M55 (stage 100, goal 1): the Statistics pane's slide-ins against the text, reduced. One build (dist-t100,
// trial/100); the arm is the label's state suffix (series-100-m55.sh): `stats.none` (as main), `stats.off`
// (st-slide:off), `stats.step` (st-slide:step, the quiet page's 20 Hz steps), `still.none` (the control, no pane, no
// kills). Clients chromium (text by S3), firefox and firefox0 (rule W), as reduce-m51.mjs / reduce-m52.mjs: the text
// BY TIME (r8 F6): for each send the first output-DOM mark after it, then rule W (the first whole-window commit 3.6 ms
// or more after that mark) and S3 (the first commit over the output pane). Per run: the median, p90 and the slow
// tenth's mean (the slowest 10 % of the sends), package W and client CPU at rest; and where the text fell in the
// slides: for each send, the text's DOM mark minus the latest slide start before it (the trial's __wcTrial100.t), the
// share of sends whose text came while a slide ran (0-200 ms after its start). Per client and state: each arm's run
// medians (min–max, spread) and their mean; off and step against none, and step against off, by r9 (different only if
// |Δ| ≥ 1 ms and more than either side's spread).
//   node notes/research/latency/reduce-m55.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s100, or $M55_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M55_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s100') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m55.mjs m55-a-r1 ...');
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
      const [state, arm = 'none'] = h[4].split('.');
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

/** Where each send's text fell in the slides: the mark minus the latest slide start before it (starts < 2 ms apart are one). */
function alignment(d, marks, t100) {
  if (!t100 || !t100.n) return null;
  const T = [t100.t0];
  for (const x of t100.d ? t100.d.split(',') : []) T.push(T[T.length - 1] + Number(x));
  const starts = [];
  for (const x of T.map((v) => v / 10 - d.midnight)) if (!(x - starts[starts.length - 1] < 2)) starts.push(x);
  const lag = [];
  let inSlide = 0, n = 0;
  for (const o of marks) {
    if (!Number.isFinite(o)) continue;
    n++;
    let s = NaN;
    for (const x of starts) { if (x <= o + 1) s = x; else break; }
    const l = o - s;
    if (Number.isFinite(l) && l < 1000) lag.push(l);
    if (l >= -1 && l <= 200) inSlide++;
  }
  return { starts: starts.length, n, inSlide, share: n ? inSlide / n : NaN, lag: med(lag), lag10: lag.length ? [...lag].sort((a, b) => a - b)[Math.floor(lag.length * 0.1)] : NaN, lag90: p90(lag) };
}

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.label}.json`;
    let text = null, align = null;
    if (fs.existsSync(file)) {
      try {
        const d = JSON.parse(fs.readFileSync(file, 'utf8'));
        text = textByTime(d);
        align = alignment(d, text.marks, r.verify?.t100);
      } catch (e) { text = { error: String(e).slice(0, 60) }; }
    }
    rows.push({ ...r, text, align });
  }
}
const pick = (r) => (r.client === 'chromium' ? [r.text?.S, r.text?.S90, r.text?.Sslow] : [r.text?.W, r.text?.W90, r.text?.Wslow]);

console.log('# M55 per run: idle W / CPU % / pictures/s (sends W, CPU) | text (Chromium S3, Firefox rule W): median / p90 / slow tenth (n) | kills, slides row+card started / skipped / paused, ends min–max ms | the text in the slides: share, lag median (p10–p90) ms | quiet page');
for (const r of rows) {
  const v = r.verify ?? {}, T = v.t100, q = v.q ?? {}, st = v.st;
  const [m, p, s] = pick(r);
  console.log(
    `${r.block.padEnd(10)} r${r.round} ${r.client.padEnd(8)} ${r.label.padEnd(11)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 5)} % ${fx(r.idle?.pics, 1, 5)}/s (${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 3)} %)`,
    `| ${fx(m)} / ${fx(p)} / ${fx(s)} (${r.client === 'chromium' ? r.text?.nS : r.text?.nW})`,
    `| kills ${T?.kills ?? '-'} (${st?.count ?? '-'} shown, ${st?.rows ?? '-'} rows) slides ${T ? `${T.started.row}+${T.started.card} / ${T.skipped.row}+${T.skipped.card} / ${T.paused}` : '-'} ends ${T?.durMin ?? '-'}–${T?.durMax ?? '-'}`,
    `| ${r.align ? `${fx(r.align.share * 100, 0, 3)} % lag ${fx(r.align.lag)} (${fx(r.align.lag10)}–${fx(r.align.lag90)})` : '-'}`,
    `| ${q.quietClock ?? '-'} t${q.quiet?.tests ?? '-'} adopts ${q.quiet?.adopts ?? '-'} steps ${q.quiet?.steps ?? '-'} stepped ${q.quiet?.stepped ?? '-'}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID` : '',
  );
}

console.log('\n# checks (nothing below this line but the summary: every run as expected)');
const WANT_LS = { none: null, off: 'st-slide:off', step: 'st-slide:step' };
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.label}`;
  const v = r.verify, T = v?.t100, q = v?.q, st = v?.st;
  if (r.invalid.length) console.log(`${at}: ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 70)).join('; ')})`);
  const [m] = pick(r);
  if (!r.text || r.text.error || !Number.isFinite(m) || !((r.client === 'chromium' ? r.text.nS : r.text.nW) > 60)) console.log(`${at}: text ${r.text?.error ?? `n ${r.client === 'chromium' ? r.text?.nS : r.text?.nW}`}`);
  if (!v) { console.log(`${at}: no end verify`); continue; }
  if ((q?.trialLS ?? null) !== WANT_LS[r.arm]) console.log(`${at}: wc-trial '${q?.trialLS}', want '${WANT_LS[r.arm]}'`);
  if (q?.quietClock !== 'timer' || q?.quiet?.tests !== 0) console.log(`${at}: quiet page ${q?.quietClock} tests ${q?.quiet?.tests}`);
  if (r.state === 'still') {
    if (st && st.rect?.[2] > 0) console.log(`${at}: the Statistics pane is shown in still`);
    continue;
  }
  if (!st || st.state !== 'run') { console.log(`${at}: the Statistics pane not in a run (${JSON.stringify(st)?.slice(0, 80)})`); continue; }
  if (st.overOut !== false) console.log(`${at}: the Statistics pane overlaps the output pane (${st.rect})`);
  const sends = r.text?.marks?.length ?? 0;
  if (!T) { console.log(`${at}: no __wcTrial100`); continue; }
  if (T.mode !== r.arm) console.log(`${at}: trial mode ${T.mode}, want ${r.arm}`);
  const kills = (r.header?.kills ?? 0);
  if (!(T.kills >= kills - 1) || String(kills) !== st.count) console.log(`${at}: the pane drew ${T.kills} kills (count ${st.count}), the server sent ${kills}`);
  if (!(st.rows >= 10)) console.log(`${at}: only ${st.rows} list rows in the DOM`);
  const want = kills - 1; // every kill slides the card; every kill but the first a row
  if (r.arm === 'off') {
    if (T.started.row + T.started.card > 0) console.log(`${at}: off started ${T.started.row}+${T.started.card} slides`);
    if (!(T.skipped.card >= want && T.skipped.row >= want - 1)) console.log(`${at}: off skipped only ${T.skipped.row}+${T.skipped.card} (want about ${want - 1}+${want})`);
  } else {
    if (!(T.started.card >= want && T.started.row >= want - 1)) console.log(`${at}: only ${T.started.row}+${T.started.card} slides started (want about ${want - 1}+${want})`);
    if (T.skipped.row + T.skipped.card > 0) console.log(`${at}: ${T.skipped.row}+${T.skipped.card} skipped`);
    if (r.arm === 'step') {
      if (T.paused !== T.started.row + T.started.card) console.log(`${at}: step: ${T.paused} of ${T.started.row + T.started.card} paused at the hand-off`);
      if (!(T.durMin >= 190)) console.log(`${at}: step: a slide ended after ${T.durMin} ms`);
      if (!(q.quiet?.adopts >= T.paused)) console.log(`${at}: step: the quiet page took ${q.quiet?.adopts} (paused ${T.paused})`);
    } else {
      if (T.paused > 0) console.log(`${at}: none: ${T.paused} paused`);
      if ((q.quiet?.adopts ?? 0) > 0) console.log(`${at}: none: the quiet page took ${q.quiet.adopts}`);
    }
    if (!r.align || !(r.align.share >= 0.8)) console.log(`${at}: the text came in a slide in only ${fx((r.align?.share ?? 0) * 100, 0, 0)} % of ${sends} sends (lag median ${fx(r.align?.lag)})`);
  }
}

console.log('\n# summary per client and state: arm | idle W min–max (mean) | CPU % | text median: runs min–max (spread) mean | p90 mean | slow tenth mean; then the differences (r9)');
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
const side = (rs) => {
  const m = rs.map((r) => pick(r)[0]).filter(Number.isFinite), p = rs.map((r) => pick(r)[1]).filter(Number.isFinite), s = rs.map((r) => pick(r)[2]).filter(Number.isFinite);
  const W = rs.map((r) => r.idle?.W).filter((x) => Number.isFinite(x) && x > 0), C = rs.map((r) => r.idle?.cpu).filter(Number.isFinite);
  return { n: rs.length, m, W, C, mm: mean(m), pm: mean(p), sm: mean(s), sp: m.length ? Math.max(...m) - Math.min(...m) : NaN };
};
const verdict = (a, b) => {
  const d = b.mm - a.mm;
  return Number.isFinite(d) ? `${fx(d, 1, 0)} (${Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level'}), p90 ${fx(b.pm - a.pm, 1, 0)}, slow tenth ${fx(b.sm - a.sm, 1, 0)}, W ${fx(mean(b.W) - mean(a.W), 2, 0)}, CPU ${fx(mean(b.C) - mean(a.C), 1, 0)}` : '-';
};
const CL = ['chromium', 'firefox', 'firefox0'];
for (const c of [...new Set(rows.map((r) => r.client))].sort((a, b) => CL.indexOf(a) - CL.indexOf(b))) {
  for (const s of ['stats', 'still']) {
    const arms = {};
    for (const a of ['none', 'off', 'step']) {
      const rs = rows.filter((r) => r.client === c && r.state === s && r.arm === a);
      if (rs.length) arms[a] = side(rs);
    }
    if (!Object.keys(arms).length) continue;
    console.log(`${c} ${s}${c === 'chromium' ? ' (S3)' : ' (W)'}`);
    for (const [a, x] of Object.entries(arms)) console.log(`  ${a.padEnd(5)} n${x.n} ${rng(x.W, 2)} (${fx(mean(x.W), 2, 0)}) W | ${rng(x.C, 0)} % | ${rng(x.m)} (${fx(x.sp, 1, 0)}) ${fx(x.mm, 1, 0)} | ${fx(x.pm, 1, 0)} | ${fx(x.sm, 1, 0)}`);
    if (arms.none && arms.off) console.log(`  off − none:  ${verdict(arms.none, arms.off)}`);
    if (arms.none && arms.step) console.log(`  step − none: ${verdict(arms.none, arms.step)}`);
    if (arms.off && arms.step) console.log(`  step − off:  ${verdict(arms.off, arms.step)}`);
  }
}
// stats.none against the still control, per client (the slides and the pane together; different layouts and send rates)
for (const c of CL) {
  const a = rows.filter((r) => r.client === c && r.label === 'still.none'), b = rows.filter((r) => r.client === c && r.label === 'stats.none');
  if (a.length && b.length) console.log(`${c}: stats.none − still.none: ${verdict(side(a), side(b))} (not a change effect: another layout, kills, sends every 1.0–1.5 s)`);
}
