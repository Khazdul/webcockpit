// M55b (stage 100, goal 1, review r20 F7): the final series of the Statistics slide-ins fix, reduced. Two builds, the
// arm is the label's suffix (series-100-m55b.sh): A `main` (dist-m100, bench/100-main) and B `feat` (dist-f100,
// bench/100-feat, the slides stepped in Blink only). States `stats` (the pane, a kill before every reply) and `still`
// (the control: no pane, no kills). Clients chromium (text by S3), firefox and firefox0 (rule W), the text BY TIME as
// reduce-m55.mjs (r8 F6): for each send the first output-DOM mark after it, then rule W (the first whole-window commit
// 3.6 ms or more after that mark) and S3 (the first commit over the output pane). Per run: median, p90, the slow
// tenth's mean, package W and client CPU at rest and in the sends phase, and the verify without the trial code
// (r20 F7.3): the quiet page's adopts and steps, the pane's kill count against the server's, rows, overOut, and the
// pane's animations in the probe (one kill after the idle phase, sampled WC_KILL_PROBE ms later: 'paused' = stepped).
// Expected: Chromium feat stats adopts about 2 per kill and the probe's slides paused; main adopts 0 and running;
// Gecko adopts 0 and running on both builds; still adopts 0 everywhere. Per client and state: each arm's run
// medians (min–max, spread) and their mean, B − A by r9 (different only if |Δ| ≥ 1 ms and more than either side's
// spread), with p90, slow tenth, W at rest, W and CPU in the sends phase.
//   node notes/research/latency/reduce-m55b.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s100, or $M55_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M55_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s100') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m55b.mjs m55b-main-r1 ...');
  process.exit(2);
}
const ARMS = ['main', 'feat'];
const GECKO = new Set(['firefox', 'firefox0']);

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      const [state, arm = '?'] = h[4].split('.');
      cur = { block: h[1], round: h[2], client: h[3], label: h[4], state, arm, idle: null, sendsCost: null, invalid: [], verify: null, verify0: null, header: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c && +c[1] > 0) cur.idle = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.sendsCost = { W: +cs[2], cpu: +cs[3], pics: +cs[4] };
    const k = line.match(/ kills (\d+) \(warm-up (\d+), lead (\d+) ms, gap (\d+) ms, xp \d+(?:, probe (\d+) ms)?\)/);
    if (k) cur.header = { kills: +k[1], warm: +k[2], lead: +k[3], gap: +k[4], probe: k[5] ? +k[5] : 0 };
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

/** r8 F6: the text by time, rule W and S3 (reduce-m51.mjs, reduce-m55.mjs). */
function textByTime(d) {
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], S = [], wr = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); S.push(NaN); continue; }
    wr.push(o - t);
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
  return { write: med(wr), W: med(W), W90: p90(W), Wslow: slow(W), nW: W.filter(Number.isFinite).length, S: med(S), S90: p90(S), Sslow: slow(S), nS: S.filter(Number.isFinite).length, sends: d.sends.length - 1 };
}

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.label}.json`;
    let text = null;
    if (fs.existsSync(file)) {
      try { text = textByTime(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
    }
    rows.push({ ...r, text });
  }
}
const pick = (r) => (r.client === 'chromium' ? [r.text?.S, r.text?.S90, r.text?.Sslow, r.text?.nS] : [r.text?.W, r.text?.W90, r.text?.Wslow, r.text?.nW]);
const pst = (o) => (o && Object.keys(o).length ? Object.entries(o).map(([k, n]) => `${k} ${n}`).join(' ') : 'none');

console.log('# M55b per run: idle W / CPU % / pictures/s (sends W, CPU) | text (Chromium S3, Firefox rule W): median / p90 / slow tenth (n) | kills sent / shown, rows | quiet page: adopts, steps | the probe: the pane\'s animations (state+currentTime ms)');
for (const r of rows) {
  const v = r.verify ?? {}, q = v.q ?? {}, st = v.st;
  const [m, p, s, n] = pick(r);
  console.log(
    `${r.block.padEnd(13)} r${r.round} ${r.client.padEnd(8)} ${r.label.padEnd(11)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 5)} % ${fx(r.idle?.pics, 1, 5)}/s (${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 3)} %)`,
    `| ${fx(m)} / ${fx(p)} / ${fx(s)} (${n ?? '-'})`,
    `| kills ${r.header?.kills ?? '-'} / ${st?.count ?? '-'}, ${st?.rows ?? '-'} rows`,
    `| ${q.quietClock ?? '-'} t${q.quiet?.tests ?? '-'} adopts ${q.quiet?.adopts ?? '-'} steps ${q.quiet?.steps ?? '-'}`,
    `| probe ${st ? `${pst(st.anims)} [${st.play}]` : '-'}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID` : '',
  );
}

console.log('\n# checks (nothing below this line but the summary: every run as expected)');
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.label}`;
  const v = r.verify, q = v?.q, st = v?.st;
  if (!ARMS.includes(r.arm)) console.log(`${at}: unknown arm ${r.arm}`);
  if (r.invalid.length) console.log(`${at}: ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 70)).join('; ')})`);
  const [m, , , n] = pick(r);
  if (!r.text || r.text.error || !Number.isFinite(m) || !(n > 0.75 * (r.text.sends ?? 0))) console.log(`${at}: text ${r.text?.error ?? `n ${n} of ${r.text?.sends}`}`);
  if (!v) { console.log(`${at}: no end verify`); continue; }
  if (v.t100) console.log(`${at}: window.__wcTrial100 is there (a trial build?)`);
  if ((q?.trialLS ?? null) !== null) console.log(`${at}: wc-trial '${q?.trialLS}', want none`);
  if (q?.quietClock !== 'timer' || q?.quiet?.tests !== 0) console.log(`${at}: quiet page ${q?.quietClock} tests ${q?.quiet?.tests}`);
  const adopts = q?.quiet?.adopts;
  if (r.state === 'still') {
    if (st && st.rect?.[2] > 0) console.log(`${at}: the Statistics pane is shown in still`);
    if (adopts !== 0) console.log(`${at}: still: the quiet page took ${adopts}`);
    continue;
  }
  if (!st || st.state !== 'run') { console.log(`${at}: the Statistics pane not in a run (${JSON.stringify(st)?.slice(0, 80)})`); continue; }
  if (st.overOut !== false) console.log(`${at}: the Statistics pane overlaps the output pane (${st.rect})`);
  const kills = r.header?.kills ?? 0;
  if (!(r.header?.probe > 0)) console.log(`${at}: no probe kill in the header`);
  if (String(kills) !== st.count) console.log(`${at}: the pane shows ${st.count} kills, the server sent ${kills}`);
  if (!(st.rows >= 10)) console.log(`${at}: only ${st.rows} list rows in the DOM`);
  const an = st.anims ?? {}, paused = an.paused ?? 0, running = an.running ?? 0;
  const stepped = r.arm === 'feat' && !GECKO.has(r.client);
  if (stepped) {
    // every kill slides the card, every kill but the first a row: 2 kills - 1
    if (!(adopts >= 2 * kills - 3)) console.log(`${at}: feat Blink: the quiet page took only ${adopts} (want about ${2 * kills - 1})`);
    if (!(paused >= 1) || running > 0) console.log(`${at}: feat Blink: the probe's slides ${pst(an)}, want paused (stepped)`);
  } else {
    if (adopts !== 0) console.log(`${at}: ${r.arm}${GECKO.has(r.client) ? ' Gecko' : ''}: the quiet page took ${adopts}, want 0`);
    if (!(running >= 1) || paused > 0) console.log(`${at}: ${r.arm}: the probe's slides ${pst(an)}, want running (the browser's clock)`);
  }
}

console.log('\n# summary per client and state: arm | idle W min–max (mean) | CPU % | sends W (mean) | sends CPU % (mean) | text median: runs min–max (spread) mean | p90 mean | slow tenth mean; then feat − main (r9)');
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
const fin = (a) => a.filter(Number.isFinite);
const side = (rs) => {
  const m = fin(rs.map((r) => pick(r)[0])), p = fin(rs.map((r) => pick(r)[1])), s = fin(rs.map((r) => pick(r)[2]));
  const W = rs.map((r) => r.idle?.W).filter((x) => Number.isFinite(x) && x > 0), C = fin(rs.map((r) => r.idle?.cpu));
  const SW = rs.map((r) => r.sendsCost?.W).filter((x) => Number.isFinite(x) && x > 0), SC = fin(rs.map((r) => r.sendsCost?.cpu));
  return { n: rs.length, m, W, C, SW, SC, mm: mean(m), pm: mean(p), sm: mean(s), sp: m.length ? Math.max(...m) - Math.min(...m) : NaN };
};
const verdict = (a, b) => {
  const d = b.mm - a.mm;
  return Number.isFinite(d) ? `${fx(d, 1, 0)} (${Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level'}), p90 ${fx(b.pm - a.pm, 1, 0)}, slow tenth ${fx(b.sm - a.sm, 1, 0)}, W at rest ${fx(mean(b.W) - mean(a.W), 2, 0)}, sends W ${fx(mean(b.SW) - mean(a.SW), 2, 0)}, sends CPU ${fx(mean(b.SC) - mean(a.SC), 1, 0)} %` : '-';
};
const CL = ['chromium', 'firefox', 'firefox0'];
for (const c of [...new Set(rows.map((r) => r.client))].sort((a, b) => CL.indexOf(a) - CL.indexOf(b))) {
  for (const s of ['stats', 'still']) {
    const arms = {};
    for (const a of ARMS) {
      const rs = rows.filter((r) => r.client === c && r.state === s && r.arm === a);
      if (rs.length) arms[a] = side(rs);
    }
    if (!Object.keys(arms).length) continue;
    console.log(`${c} ${s}${c === 'chromium' ? ' (S3)' : ' (W)'}`);
    for (const [a, x] of Object.entries(arms)) console.log(`  ${a.padEnd(5)} n${x.n} ${rng(x.W, 2)} (${fx(mean(x.W), 2, 0)}) W | ${rng(x.C, 0)} % | ${fx(mean(x.SW), 2, 0)} W | ${fx(mean(x.SC), 0, 0)} % | ${rng(x.m)} (${fx(x.sp, 1, 0)}) ${fx(x.mm, 1, 0)} | ${fx(x.pm, 1, 0)} | ${fx(x.sm, 1, 0)}`);
    if (arms.main && arms.feat) console.log(`  feat − main: ${verdict(arms.main, arms.feat)}`);
  }
}
