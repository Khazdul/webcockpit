// M43 (stage 98, goal 2): the quiet page's final series, reduced. For each run of the blocks m43-{m,f}-r{1,2}
// (~/.cache/webcockpit-latency/s98, or $M43_ROOT): the idle phase's package W, client CPU and pictures/s (the series log),
// the end verify's quiet-page fields (data-wc-quiet-clock; the pulse's and the fills' animations by state: stepped =
// paused), and the text read BY TIME (r8 F6, review/scripts/r8m/grouptext.mjs): for each send the first output-DOM mark
// after it, then rule W (the first whole-window commit 3.6 ms or more after that mark) and S3 (the first commit over the
// output pane). The group runs' per-send marks are misaligned by the group writes, so every state is read this way (it
// reproduces the still state's per-send figures, r8). Then per client and state: main's and feat's runs side by side.
//   node notes/research/latency/reduce-m43.mjs [block ...]
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M43_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s98') + '/';
const blocks = process.argv.slice(2).length ? process.argv.slice(2) : ['m43-m-r1', 'm43-f-r1', 'm43-f-r2', 'm43-m-r2'];

/** The series log's runs: header, idle cost, end verify, INVALID lines. */
function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      cur = { block: h[1], round: h[2], client: h[3], state: h[4], idle: null, invalid: [], verify: null, verify0: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+\d+ s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c) cur.idle = { W: +c[1], cpu: +c[2], pics: +c[3] };
    const v0 = !line.includes('verify(end)') && line.match(/ verify=(\{.*?\})  /);
    if (v0) try { cur.verify0 = JSON.parse(v0[1]); } catch { /* leave */ }
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.verify = JSON.parse(v[1]); } catch { /* leave */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

/** r8 F6: the text by time. */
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
  return { write: med(wr), W: med(W), W90: p90(W), nW: W.filter(Number.isFinite).length, S: med(S), S90: p90(S), nS: S.filter(Number.isFinite).length, marks: outs.length };
}

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.state}.json`;
    let text = null;
    if (fs.existsSync(file)) try { text = textByTime(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
    rows.push({ ...r, build: b.match(/m4[36]-([mf])/)?.[1] ?? '?', text });
  }
}

/** The quiet page's grid steps and extra passes a second between the start and the end verify (feat only). */
const rate = (r) => {
  const a = r.verify0?.q?.quiet, b = r.verify?.q?.quiet;
  if (!a || !b || !(b.at > a.at)) return '-';
  const s = (b.at - a.at) / 1000;
  return `${((b.steps - a.steps) / s).toFixed(1)}+${((b.adopts - a.adopts) / s).toFixed(1)}/s t${b.tests}`;
};
const st = (o) => (o ? Object.entries(o).map(([k, v]) => `${k}:${v}`).join(',') || '-' : '-');
console.log('# M43 per run: idle W / CPU % / pictures/s | text by time (r8 F6): write, rule W median / p90 (n), S3 median / p90 | the quiet page at the end (steps: grid + extra passes a second over the run, tN: tests)');
for (const r of rows) {
  const q = r.verify?.q ?? {};
  const t = r.text ?? {};
  console.log(
    `${r.block.padEnd(9)} ${r.client.padEnd(8)} ${r.state.padEnd(6)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 6)} % ${fx(r.idle?.pics, 1, 6)}/s`,
    `| wr ${fx(t.write)} W ${fx(t.W)} / ${fx(t.W90)} (${t.nW ?? '-'}) S3 ${fx(t.S)} / ${fx(t.S90)}`,
    `| clock ${q.quietClock ?? '-'} pulse ${st(q.pulse)} fills ${st(q.fills)} steps ${rate(r)} balClock ${r.verify?.balClock ?? '-'}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 50)).join('; ')})` : '',
  );
}

// Expected stepping: feat with frame_rate 0 in pulse/group says 'timer' and leaves its animations paused; main and the
// controls never pause them (an animation paused on main or in a control is a fault of the run or the build).
console.log('\n# checks');
for (const r of rows) {
  const q = r.verify?.q;
  if (!q) { console.log(`${r.block} ${r.client} ${r.state}: no end verify`); continue; }
  const paused = (q.pulse?.paused ?? 0) + (q.fills?.paused ?? 0);
  const want = r.build === 'f' && (r.client === 'firefox0' || !!process.env.Q_ALL) && r.state !== 'still'; // M46: Q_ALL=1, q-all steps in every browser
  if (r.state === 'pulse' && !q.pulsing) console.log(`${r.block} ${r.client} pulse: no timer pulsing at the end`);
  if (want && r.client === 'firefox0' && q.quietClock !== 'timer') console.log(`${r.block} ${r.client} ${r.state}: quiet clock ${q.quietClock}, not 'timer'`);
  if (want && r.state === 'pulse' && paused === 0) console.log(`${r.block} ${r.client} pulse: nothing paused (not stepped?)`);
  if (!want && paused > 0) console.log(`${r.block} ${r.client} ${r.state}: ${paused} paused animations where nothing is stepped`);
  if (r.build === 'm' && q.quietClock) console.log(`${r.block} ${r.client} ${r.state}: main says quiet clock ${q.quietClock}`);
}

console.log('\n# per client and state: main | feat (each run; idle W, CPU, text W median / p90 by time)');
const key = (r) => `${r.client} ${r.state}`;
for (const k of [...new Set(rows.map(key))].sort()) {
  const side = (b) => rows.filter((r) => key(r) === k && r.build === b).map((r) => `${fx(r.idle?.W, 2, 5)} W ${fx(r.idle?.cpu, 0, 4)} % ${fx(r.text?.W)} / ${fx(r.text?.W90)}`).join('  ;  ');
  console.log(`${k.padEnd(16)} m: ${side('m')}\n${''.padEnd(16)} f: ${side('f')}`);
}
