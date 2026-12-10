// Stage 102: the released v0.31.6 against today's main (and the trial s3), reduced (series-102-release.sh).
// Label `<cell>.<build>`: cells A (Firefox, default page, unprompted), B (Firefox, after a typed command), C (Chromium,
// a pulsing timer and group bars), D (Chromium, default page, unprompted); builds rel, main, s3.
// The ruler: server socket write -> the client's commit that carries the text, as reduce-m51.mjs / reduce-m60.mjs
// (review r8 F6): per send the output pane's DOM mark, then
//   rule W (Firefox): the first whole-window commit (damage from 0,0, 3000 px wide or more) 3.6 ms or more after it,
//   S3 (Chromium):    the first commit whose damage covers the output pane, 3.6 ms or more after it.
// The other rule is printed beside it for information only. The first send of a run is dropped, as everywhere.
// Per run: median, p90 (the slow tenth's edge), the share of replies later than 20 ms, n, package W and client CPU
// over the sends phase, pictures/s; what the page showed at both verifies.
// Per cell and build: the run medians, their mean, and the pooled sends.
// Per cell: the difference of the builds (the statistic, fixed in advance as in M60: the mean of the run medians;
// "different" only if |d| >= 1 ms and more than either side's spread of run medians), with each side's range of
// runs; and where both sides have four runs (A, B, D main/s3) a bootstrap 95 % interval of the difference of the
// pooled medians (10 000 resamples of the pooled sends, seeded), with the same interval when whole runs are
// resampled first (runs as the unit: four a side, so wide and coarse).
// M68 (series-102-release.sh with W102_SERIES=m68): cell D, builds main and feat (the page path in Gecko only), six
// runs a side; the same reduction, the stage dir and the plan from $S102 and $W102_PLAN.
// Package W: RAPL's energy counter wraps at max_energy_range_uj (about 262 144 J here, a day or so at these
// watts); a run across the wrap gets the range added (M67's s3 block 03 r2 printed -2916 W without it).
//   node notes/research/latency/reduce-102.mjs                 the blocks of s102/series-102.plan (or $W102_PLAN)
//   node notes/research/latency/reduce-102.mjs block ...       these blocks (under $S102 or ~/.cache/webcockpit-latency/s102)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.S102 ?? process.env.HOME + '/.cache/webcockpit-latency/s102') + '/';
const LATE = 20;
// The package counter's range in J (the dump has the counter's readings only): this machine's when it cannot be read.
const RAPL_RANGE = (() => { try { return Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/max_energy_range_uj', 'utf8')) / 1e6; } catch { return 262143.32885; } })();
let blocks = process.argv.slice(2);
if (!blocks.length) {
  const plan = process.env.W102_PLAN ?? ROOT + 'series-102.plan';
  if (!fs.existsSync(plan)) { console.error(`no blocks given and no ${plan}`); process.exit(2); }
  blocks = fs.readFileSync(plan, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')[0]);
}

/** The runs of a block's text file: label, INVALID and STOP lines, pictures/s. */
function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      const [cell, build = '?'] = h[4].split('.');
      cur = { block: h[1], round: h[2], client: h[3], label: h[4], cell, build, invalid: [], pics: NaN };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.pics = +cs[4];
    if (line.startsWith('# INVALID') || line.startsWith('# STOP')) cur.invalid.push(line.slice(2));
  }
  return out;
}

/** Per send (the first dropped): the time to the commit by rule W and by S3, NaN where there is none. */
function textByTime(d) {
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], S = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); S.push(NaN); continue; }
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
  return { W, S };
}

const fin = (a) => a.filter(Number.isFinite);
const late = (a) => { const v = fin(a); return v.length ? v.filter((x) => x > LATE).length / v.length : NaN; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${Math.min(...a).toFixed(d)}–${Math.max(...a).toFixed(d)}` : '-');
const pct = (x) => (Number.isFinite(x) ? (x * 100).toFixed(0).padStart(3) + ' %' : '    -');

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.label}.json`;
    let d = null;
    if (fs.existsSync(file)) { try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { r.invalid.push(`dump unreadable: ${String(e).slice(0, 50)}`); } }
    else r.invalid.push('no dump');
    if (d) {
      try {
        const t = textByTime(d);
        r.ruler = r.client === 'chromium' ? 'S3' : 'W';
        r.lat = r.client === 'chromium' ? t.S : t.W;   // the ruler's times, one a send
        r.other = r.client === 'chromium' ? t.W : t.S;
        r.sends = t.W.length;
      } catch (e) { r.invalid.push(`text: ${String(e).slice(0, 60)}`); }
      const c = d.costs?.sends;
      if (c?.length === 2) {
        const s = (c[1].t - c[0].t) / 1000;
        let e = c[1].e.package - c[0].e.package;
        if (e < 0) { e += RAPL_RANGE; r.wrapped = true; }   // the counter wrapped during the sends
        r.W = e / s; r.cpu = ((c[1].cpu - c[0].cpu) / s) * 100; r.secs = s;
      }
      r.v0 = d.verify ?? null; r.v1 = d.verifyEnd ?? null;
      r.ua = d.info?.ua ?? '';
    }
    rows.push(r);
  }
}
if (!rows.length) { console.error(`no runs in ${blocks.join(' ')} under ${ROOT}`); process.exit(1); }

const wxOf = (v) => { const w = v?.w102?.wx; return !w ? '?' : w.phAll === 0 ? 'canvas' : w.ph ? 'ph' : w.page ? 'page' : 'none'; };
const showed = (r) => {
  const a = r.v0?.w102, b = r.v1?.w102;
  const parts = [`blink ${r.v1?.blink ?? '?'}`, r.v1?.weather ? `sky ${wxOf(r.v0)}→${wxOf(r.v1)}` : 'weather off'];
  if (r.cell === 'C') parts.push(`pulsing ${a?.pulsing ?? '?'}→${b?.pulsing ?? '?'} (${JSON.stringify(b?.pulse ?? {})}, line ${b?.pulseLine ?? '-'} s ago) fills ${JSON.stringify(b?.fills ?? {})} rows ${b?.tmRows ?? '?'}`);
  return parts.join(', ');
};

console.log(`# stage 102 per run (later than ${LATE} ms = "late"): the ruler's median / p90 / late share (n of sends) | the other rule's median | sends phase: package W, client CPU %, pictures/s | what the page showed (sky: canvas = worker canvases, no page path in the build; page = the page path; ph = placeholders; warm-up→end)`);
for (const r of rows) {
  const v = fin(r.lat ?? []);
  console.log(
    `${r.block.padEnd(15)} r${r.round} ${r.client.padEnd(8)} ${r.label.padEnd(7)}`,
    `| ${r.ruler ?? '-'} ${fx(med(v))} / ${fx(p90(v))} / ${pct(late(v))} (${v.length} of ${r.sends ?? '?'})`,
    `| ${r.ruler === 'W' ? 'S3' : 'W'} ${fx(med(fin(r.other ?? [])))}`,
    `| ${fx(r.W, 2, 6)} W${r.wrapped ? ' (counter wrap, range added)' : ''} ${fx(r.cpu, 0, 4)} % ${fx(r.pics, 1, 5)}/s`,
    `| ${showed(r)}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID` : '',
  );
}

console.log('\n# checks (nothing below this line but the summary: every run as planned)');
const uaOf = { firefox: /Firefox\//, chromium: /Chrome\// };
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.label}`;
  for (const x of r.invalid) console.log(`${at}: ${x.replace('INVALID: ', '').slice(0, 110)}`);
  if (!r.lat) continue;
  const v = fin(r.lat);
  if (!(v.length > r.sends * 0.75)) console.log(`${at}: only ${v.length} of ${r.sends} sends have a commit by the ruler`);
  if (!r.block.includes(`-${r.build}`)) console.log(`${at}: build ${r.build} in block ${r.block}`);
  if (!uaOf[r.client]?.test(r.ua)) console.log(`${at}: user agent ${r.ua.slice(0, 60)}`);
  const wantBlink = r.build === 'rel' ? 'on' : 'off';
  if (r.v0?.blink !== wantBlink || r.v1?.blink !== wantBlink) console.log(`${at}: blink ${r.v0?.blink}→${r.v1?.blink}, want ${wantBlink} (the build's default)`);
  const wantW = r.cell !== 'C' || r.v1?.weather === true ? null : false;
  if (r.cell !== 'C' && !(r.v0?.weather && r.v1?.weather)) console.log(`${at}: the weather is not on`);
  if (wantW === false && r.v0?.weather) console.log(`${at}: the weather changed in the run`);
  if (r.v1?.weather) {
    const a = wxOf(r.v0), b = wxOf(r.v1);
    if (r.build === 'rel' && (a !== 'canvas' || b !== 'canvas')) console.log(`${at}: sky ${a}→${b}, want canvas (v0.31.6 has no page path)`);
    if ((r.build === 's3' || r.build === 'feat') && (a !== 'ph' || b !== 'ph')) console.log(`${at}: sky ${a}→${b}, want ph→ph (${r.build}: no page path in Chromium)`);
    // main: a settled day is on the page path in both browsers; a bird or an insect moves it to the placeholders
    // for a while (the sky is not controlled in a plain build), so this is a note, not a fault.
    if (r.build === 'main' && (a !== 'page' || b !== 'page')) console.log(`${at}: note: sky ${a}→${b} (main on the placeholders at a verify: the free sky was busy then)`);
  }
  if (r.v1?.clock && (r.v1.clock.sync !== 'minute' || r.v1.clock.period !== 'day')) console.log(`${at}: the game clock ${JSON.stringify(r.v1.clock)}, want minute/day`);
  if (r.v0?.w102?.trialLS || r.v1?.w102?.trialLS) console.log(`${at}: a trial switch is set`);
}
// Every planned (cell, build) pair's count.
const want = { 'A.rel': 4, 'A.main': 4, 'B.rel': 4, 'B.main': 4, 'C.rel': 2, 'C.main': 2, 'D.rel': 2, 'D.main': 4, 'D.s3': 4 };
if (blocks.every((b) => /^w102-\d\d-/.test(b)) && blocks.length === 10) for (const [k, n] of Object.entries(want)) { const got = rows.filter((r) => r.label === k && r.lat).length; if (got !== n) console.log(`${k}: ${got} runs with a dump, planned ${n}`); }

// ------------------------------------------------------------------ summary
const sideOf = (cell, build) => {
  const rs = rows.filter((r) => r.cell === cell && r.build === build && r.lat);
  if (!rs.length) return null;
  const runs = rs.map((r) => fin(r.lat));
  const m = runs.map(med), q = runs.map(p90), l = runs.map((v) => late(v));
  const pooled = runs.flat();
  return { n: rs.length, runs, m, q, l, pooled, mm: mean(m), sp: Math.max(...m) - Math.min(...m), W: rs.map((r) => r.W).filter(Number.isFinite), cpu: rs.map((r) => r.cpu).filter(Number.isFinite), bad: rs.filter((r) => r.invalid.length).length };
};

// Seeded resampling (mulberry32), so the intervals are the same on every reduce.
function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const qs = (s, p) => { const h = (s.length - 1) * p, lo = Math.floor(h); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (h - lo); };
const stat = (arr) => { const s = Float64Array.from(arr).sort(); let n = 0; for (const x of s) if (x > LATE) n++; return [qs(s, 0.5), qs(s, 0.9), n / s.length]; };
const draw = (arr, rnd) => { const o = new Float64Array(arr.length); for (let i = 0; i < o.length; i++) o[i] = arr[Math.floor(rnd() * arr.length)]; return o; };
/** 95 % intervals of b − a for the median, p90 and late share; `byRun`: resample the runs first, then their sends. */
function boot(a, b, byRun, reps = 10000) {
  const rnd = rngOf(102);
  const pick = (side) => {
    if (!byRun) return draw(side.pooled, rnd);
    const parts = []; for (let i = 0; i < side.runs.length; i++) parts.push(draw(side.runs[Math.floor(rnd() * side.runs.length)], rnd));
    const o = new Float64Array(parts.reduce((n, p) => n + p.length, 0)); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; }
    return o;
  };
  const d = [[], [], []];
  for (let i = 0; i < reps; i++) { const x = stat(pick(a)), y = stat(pick(b)); for (let k = 0; k < 3; k++) d[k].push(y[k] - x[k]); }
  return d.map((v) => { const s = Float64Array.from(v).sort(); return [qs(s, 0.025), qs(s, 0.975)]; });
}
const ci = ([lo, hi], d = 1, k = 1) => `[${(lo * k).toFixed(d)}, ${(hi * k).toFixed(d)}]`;

console.log(`\n# summary per cell: build | n runs | run medians (their mean; spread) | run p90s (mean) | late share per run (pooled) | pooled sends: median / p90 (n) | package W mean (range), client CPU % mean`);
const CELLS = { A: 'Firefox, default page, unprompted text (rule W)', B: 'Firefox, default page, reply to a typed command (rule W)', C: 'Chromium, a pulsing timer and group bars, weather off (S3)', D: 'Chromium, default page with the default weather, unprompted text (S3)' };
for (const [cell, title] of Object.entries(CELLS)) {
  const sides = Object.fromEntries(['rel', 'main', 's3', 'feat'].map((b) => [b, sideOf(cell, b)]).filter(([, s]) => s));
  if (!Object.keys(sides).length) continue;
  console.log(`\n${cell}  ${title}`);
  for (const [b, s] of Object.entries(sides)) {
    console.log(`  ${b.padEnd(4)} n${s.n} | ${s.m.map((x) => x.toFixed(1)).join(' ')} (${s.mm.toFixed(1)}; ${s.sp.toFixed(1)}) | ${s.q.map((x) => x.toFixed(1)).join(' ')} (${mean(s.q).toFixed(1)}) | ${s.l.map((x) => (x * 100).toFixed(0)).join(' ')} % (${(late(s.pooled) * 100).toFixed(1)} %) | ${med(s.pooled).toFixed(1)} / ${p90(s.pooled).toFixed(1)} (${s.pooled.length}) | ${mean(s.W).toFixed(2)} W (${rng(s.W, 2)}), ${mean(s.cpu).toFixed(0)} %${s.bad ? ` | ${s.bad} run(s) with INVALID lines` : ''}`);
  }
  for (const [x, y] of [['rel', 'main'], ['main', 's3'], ['rel', 's3'], ['main', 'feat']]) {
    const a = sides[x], b = sides[y];
    if (!a || !b) continue;
    const d = b.mm - a.mm;
    const verdict = Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level';
    console.log(`  ${y} − ${x}: run medians ${d.toFixed(1)} ms (${verdict}; ${x} ${rng(a.m)}, ${y} ${rng(b.m)}), p90 ${(mean(b.q) - mean(a.q)).toFixed(1)} (${x} ${rng(a.q)}, ${y} ${rng(b.q)}), late ${((late(b.pooled) - late(a.pooled)) * 100).toFixed(1)} points, W ${(mean(b.W) - mean(a.W)).toFixed(2)}`);
    if (a.n >= 4 && b.n >= 4) {
      const p = boot(a, b, false), r = boot(a, b, true);
      console.log(`    pooled sends: median ${(med(b.pooled) - med(a.pooled)).toFixed(1)} ms, 95 % ${ci(p[0])}; p90 ${(p90(b.pooled) - p90(a.pooled)).toFixed(1)}, ${ci(p[1])}; late ${((late(b.pooled) - late(a.pooled)) * 100).toFixed(1)} points, ${ci(p[2], 1, 100)}`);
      console.log(`    runs as the unit (n ${a.n} + ${b.n}): median 95 % ${ci(r[0])}; p90 ${ci(r[1])}; late ${ci(r[2], 1, 100)} points`);
    }
  }
}
