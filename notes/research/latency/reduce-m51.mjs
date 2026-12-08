// M51 (stage 99, goal 3): the final series of stepping the pulse and the group fills in every browser (ADR 0198),
// reduced. reduce-m43.mjs (stage 98) with the checks for a feat build that steps everywhere (code review r13 F1):
// - feat (`dist-f99` = bench/99-feat): data-wc-quiet-clock 'timer' in every client and state; in the pulse and group
//   states the pulse's / fills' animations paused (stepped) and none of them running; __wcQuiet.tests() 0; about 20
//   grid steps a second while something is stepped;
// - main (`dist-m99` = bench/99-main, ADR 0197): 'frames' (or nothing, before its first test) in default Firefox and
//   Chromium, with nothing paused; 'timer' under frame_rate 0 (firefox0) with the pulse paused.
// Per run: the idle phase's package W, client CPU and pictures/s, the end verify's quiet-page fields, and the text read
// BY TIME (r8 F6): for each send the first output-DOM mark after it, then rule W (the first whole-window commit 3.6 ms or
// more after that mark) and S3 (the first commit over the output pane). Then per client and state: main | feat.
// The build is read from the block's name (`…-m-r1`, `…-f-r2`: any block name with -m- or -f- before its round).
//   node notes/research/latency/reduce-m51.mjs block ...        (blocks under ~/.cache/webcockpit-latency/s99, or $M51_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M51_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s99') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m51.mjs block ... (e.g. m51-m-r1 m51-f-r1 m51-f-r2 m51-m-r2)');
  process.exit(2);
}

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
    // (an idle phase of 0 s, the heavy state's, has no cost to read)
    const c = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c && +c[1] > 0) cur.idle = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.sendsCost = { W: +cs[2], cpu: +cs[3], pics: +cs[4] };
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

/** M51: the step writes' batches (series-99-m51.sh's hook) in the sends (first send to last send + 0.5 s) and at rest
 * (1 s after the last send to the end): batches a second, the gaps' median, p99 and largest, and gaps over 75 / 100 ms. */
function stepGaps(d, stepT) {
  if (!stepT || !stepT.n) return stepT && stepT.n === 0 ? { n: 0 } : null;
  const T = [stepT.t0 - d.midnight];
  for (const x of stepT.d ? stepT.d.split(',') : []) T.push(T[T.length - 1] + Number(x) / 10);
  const last = d.sends[d.sends.length - 1];
  const win = (a, b) => {
    const t = T.filter((x) => x >= a && x <= b);
    const g = t.slice(1).map((x, i) => x - t[i]).sort((p, q) => p - q);
    if (g.length < 2) return null;
    return { rate: (t.length - 1) / ((t[t.length - 1] - t[0]) / 1000), med: med(g), p99: g[Math.min(g.length - 1, Math.floor(g.length * 0.99))], max: g[g.length - 1], o75: g.filter((x) => x > 75).length, o100: g.filter((x) => x > 100).length, n: g.length };
  };
  return { n: T.length, sends: win(d.sends[0], last + 500), rest: win(last + 1000, Infinity) };
}

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.state}.json`;
    let text = null;
    if (fs.existsSync(file)) try { text = textByTime(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
    let gaps = null;
    if (fs.existsSync(file)) try { gaps = stepGaps(JSON.parse(fs.readFileSync(file, 'utf8')), r.verify?.q?.stepT); } catch (e) { gaps = { error: String(e).slice(0, 60) }; }
    // M51_NO_IDLE=block:round:client:state,...: runs whose idle cost is not the client's (an outside job, named in the
    // stage file); their idle W and CPU are left out, the text kept.
    const noIdle = (process.env.M51_NO_IDLE ?? '').split(',').includes(`${b}:r${r.round}:${r.client}:${r.state}`);
    rows.push({ ...r, idle: noIdle ? null : r.idle, idleDropped: noIdle || undefined, build: b.match(/-([mf])-r\d+/)?.[1] ?? '?', text, gaps });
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
console.log('# M51 per run: idle W / CPU % / pictures/s | text by time (r8 F6): write, rule W median / p90 (n), S3 median / p90 | the quiet page at the end (steps: grid + extra passes a second over the run, tN: tests)');
for (const r of rows) {
  const q = r.verify?.q ?? {};
  const t = r.text ?? {};
  console.log(
    `${r.block.padEnd(9)} r${r.round} ${r.client.padEnd(8)} ${r.state.padEnd(6)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 6)} % ${fx(r.idle?.pics, 1, 6)}/s (sends ${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 4)} %)`,
    `| wr ${fx(t.write)} W ${fx(t.W)} / ${fx(t.W90)} (${t.nW ?? '-'}) S3 ${fx(t.S)} / ${fx(t.S90)}`,
    `| clock ${q.quietClock ?? '-'} pulse ${st(q.pulse)} fills ${st(q.fills)} steps ${rate(r)} balClock ${r.verify?.balClock ?? '-'}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 50)).join('; ')})` : '',
  );
}

// Expected (ADR 0198, r13 F1): feat steps in every client; main (ADR 0197) only under frame_rate 0.
console.log('\n# checks (nothing below this line but the table: every run as expected)');
const vsync = (c) => c !== 'firefox0';
for (const r of rows) {
  const q = r.verify?.q;
  const at = `${r.block} ${r.client} ${r.state}`;
  if (r.build === '?') { console.log(`${at}: build not read from the block's name`); continue; }
  if (!q) { console.log(`${at}: no end verify`); continue; }
  const paused = (q.pulse?.paused ?? 0) + (q.fills?.paused ?? 0);
  const running = (q.pulse?.running ?? 0) + (q.fills?.running ?? 0);
  // heavy (series-99-m51.sh): the pulse state with 40 more lines a reply; checked as the pulse
  const pul = r.state === 'pulse' || r.state === 'heavy';
  const moving = pul || r.state === 'group';
  if (pul && !q.pulsing) console.log(`${at}: no timer pulsing at the end`);
  // (the pulse runs' known INVALID: the timers are in the pane, not on the Character card's stones, M40)
  const bad = r.invalid.filter((x) => !(pul && x.includes('fewer than four stones')));
  if (bad.length) console.log(`${at}: ${bad.length} INVALID (${bad.map((x) => x.replace('INVALID: ', '').slice(0, 60)).join('; ')})`);
  if (r.build === 'f') {
    if (q.quietClock !== 'timer') console.log(`${at}: feat's quiet clock ${q.quietClock}, not 'timer'`);
    if (!q.quiet) console.log(`${at}: feat without window.__wcQuiet`);
    else if (q.quiet.tests !== 0) console.log(`${at}: feat's quiet page ran ${q.quiet.tests} tests (0 expected)`);
    // (a group fill may read running when the verify falls between its start and the extra pass that takes it: M46
    // m46-f-r1 chromium group, 1 running beside paused ones; so the group is flagged only when most of it runs)
    if ((pul && running > 0) || (r.state === 'group' && running > paused)) console.log(`${at}: feat has ${running} stepped animations running on the browser's clock`);
    if (pul && (q.pulse?.paused ?? 0) === 0) console.log(`${at}: feat's pulse not paused (not stepped?)`);
    if (r.state === 'group' && (q.fills?.paused ?? 0) === 0) console.log(`${at}: feat's fills not paused at the end (not stepped, or between two slides?)`);
    const a0 = r.verify0?.q?.quiet, a1 = q.quiet;
    if (moving && a0 && a1 && a1.at > a0.at) {
      const hz = (a1.steps - a0.steps) / ((a1.at - a0.at) / 1000);
      if (!(hz > 15 && hz < 23)) console.log(`${at}: feat's grid ${hz.toFixed(1)} steps/s (about 20 expected)`);
    }
  } else {
    if (vsync(r.client)) {
      if (q.quietClock && q.quietClock !== 'frames') console.log(`${at}: main's quiet clock ${q.quietClock} in a vsync browser ('frames' or none expected)`);
      if (paused > 0) console.log(`${at}: main has ${paused} paused animations in a vsync browser (nothing is stepped there)`);
    } else {
      if (q.quietClock !== 'timer') console.log(`${at}: main's quiet clock ${q.quietClock} under frame_rate 0 ('timer' expected)`);
      if (pul && (q.pulse?.paused ?? 0) === 0) console.log(`${at}: main's pulse not paused under frame_rate 0`);
    }
    if (!vsync(r.client) || r.state === 'still') continue;
    if (moving && (q.quiet?.steps ?? 0) > 0) console.log(`${at}: main made ${q.quiet.steps} steps in a vsync browser`);
  }
}

console.log('\n# step-write batches (feat; main writes only under frame_rate 0): in the sends | at rest: batches/s, gap median / p99 / max ms, gaps > 75 ms, > 100 ms (of n)');
const gx = (w) => (w ? `${fx(w.rate, 1, 5)}/s ${fx(w.med)} / ${fx(w.p99)} / ${fx(w.max)}  >75 ${w.o75} >100 ${w.o100} (${w.n})` : '-');
for (const r of rows) {
  if (!r.gaps || !r.gaps.n) continue;
  console.log(`${r.block.padEnd(9)} r${r.round} ${r.client.padEnd(8)} ${r.state.padEnd(6)} | sends ${gx(r.gaps.sends)} | rest ${gx(r.gaps.rest)}`);
}

console.log('\n# per client and state: main | feat (each run; idle W, CPU, text W median / p90 by time)');
const key = (r) => `${r.client} ${r.state}`;
for (const k of [...new Set(rows.map(key))].sort()) {
  const side = (b) => rows.filter((r) => key(r) === k && r.build === b).map((r) => `${fx(r.idle?.W, 2, 5)} W ${fx(r.idle?.cpu, 0, 4)} % ${fx(r.text?.W)} / ${fx(r.text?.W90)}`).join('  ;  ');
  console.log(`${k.padEnd(16)} m: ${side('m')}\n${''.padEnd(16)} f: ${side('f')}`);
}

// M51 summary per client and state: each side's run medians (min–max, the spread), their mean, and feat − main of the
// means; rule W for Firefox, S3 for Chromium (M43b, r11 F3); r9: different only if |Δ| ≥ 1 ms and > either side's spread.
console.log('\n# summary: idle W (min–max; heavy: the sends phase) | CPU % | text median: runs min–max (spread) mean | slow tenth: min–max mean | f − m (median, p90) and r9');
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
for (const k of [...new Set(rows.map(key))].sort()) {
  const [client] = k.split(' ');
  const pick = (r) => (client === 'chromium' ? [r.text?.S, r.text?.S90] : [r.text?.W, r.text?.W90]);
  const side = (b) => {
    const rs = rows.filter((r) => key(r) === k && r.build === b);
    const m = rs.map((r) => pick(r)[0]).filter(Number.isFinite), p = rs.map((r) => pick(r)[1]).filter(Number.isFinite);
    // W and CPU at rest; for a state without an idle phase (heavy) the sends phase's
    const cost = (r) => (r.state === 'heavy' ? r.sendsCost : r.idle);
    const W = rs.map((r) => cost(r)?.W).filter((x) => Number.isFinite(x) && x > 0), C = rs.map((r) => cost(r)?.cpu).filter(Number.isFinite);
    return { n: rs.length, m, p, W, C, mm: m.length ? mean(m) : NaN, pm: p.length ? mean(p) : NaN, sp: m.length ? Math.max(...m) - Math.min(...m) : NaN };
  };
  const a = side('m'), b = side('f');
  const line = (s) => `n${s.n} ${rng(s.W, 2)} W | ${rng(s.C, 0)} % | ${rng(s.m)} (${fx(s.sp, 1, 0)}) ${fx(s.mm, 1, 0)} | ${rng(s.p)} ${fx(s.pm, 1, 0)}`;
  const d = b.mm - a.mm, dp = b.pm - a.pm;
  const diff = Number.isFinite(d) ? (Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level') : '-';
  console.log(`${k.padEnd(16)} m: ${line(a)}\n${''.padEnd(16)} f: ${line(b)}\n${''.padEnd(16)} f − m: median ${fx(d, 1, 0)} (${diff}), p90 ${fx(dp, 1, 0)}, W ${fx(b.W.length && a.W.length ? mean(b.W) - mean(a.W) : NaN, 2, 0)}, CPU ${fx(b.C.length && a.C.length ? mean(b.C) - mean(a.C) : NaN, 0, 0)}`);
}
