// Stage 102, M69: the report's figures measured again on the final product (series-102-m69.sh), reduced to one
// numbers file in the shape of review/r8-final-numbers.json (m41-numbers.mjs), a facts file for the movers, and tables.
//
//   node notes/research/latency/m69-numbers.mjs [--json review/m69-numbers.json] [--facts page/m69-facts.json]
//        [--series <text>] [--version <web version>]   (the json's own labels, for a later series by the same script: M72, stage 107)
//        [--plan <plan file>]   (default $S102C/series-m69.plan; the smoke's plan reduces the smoke)
//
// Reads the blocks of the plan under $S102C (default ~/.cache/webcockpit-latency/s102c): <block>.txt and the dumps
// <block>/<label>.json. Label `<block> r<round> <config> <what>.<scene>`.
// The ruler (unchanged): server socket write -> the client's Wayland commit that carries the text. Per send (the
// first of a run dropped, as everywhere):
//   Firefox (firefox0 = layout.frame_rate 0, firefox = as installed, firefoxu = unobserve-count 0)
//             rule W: the first whole-window commit (damage from 0,0, 3000 px wide or more) 3.6 ms or more after the
//             output pane's DOM mark, the mark found by time (reduce-102.mjs textByTime, review r8 F6)
//   Chromium  S3: the first commit whose damage covers the output pane, 3.6 ms or more after that mark (the same)
//   tt++, Cockpit, powwow (kitty)   the first commit after the send
//   Mudlet    the first commit holding the text area (damage from 0,214: review r9 F2, m42-numbers.mjs)
// For the comparison with M41 each page run also carries M41's own rule (`m41Rule`: Firefox rule W with the DOM mark
// taken by index, Chromium S2 = 1.5 ms after the mark; review/scripts/r5/lib.mjs), and the other rule of the pair.
// Per run: median, slow tenth (p90), n, the share of replies later than 20 ms (pages), package W (RAPL, a counter
// wrap corrected by the counter's range) and client CPU over the sends phase, pictures a second, key -> wire (typed
// scenes), the build's commit, date and start time, and what the page showed at both verifies (which weather
// canvases, the sky's picture, the clock, the pulse, the Statistics pane).
// Runs with an INVALID or STOP remark are kept in the JSON, marked, and left out of every cell.
// A cell = the runs of one profile, client, where (sky or route) and scene: its median and slow tenth are the means
// of the runs' (as M41). "Different" (r9): the means differ by 1 ms or more AND by more than either side's run spread.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { perSend, summary, q } from './review/scripts/r5/lib.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const S = process.env.S102C ?? path.join(os.homedir(), '.cache/webcockpit-latency/s102c');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const LATE = 20;
const RAPL_RANGE = (() => { try { return Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/max_energy_range_uj', 'utf8')) / 1e6; } catch { return 262143.32885; } })();
const planFile = opt('--plan') ?? path.join(S, 'series-m69.plan');
if (!fs.existsSync(planFile)) { console.error(`no plan at ${planFile}`); process.exit(2); }
const plan = fs.readFileSync(planFile, 'utf8').split('\n').filter(Boolean).map((l) => { const [block, profile, runs] = l.split('\t'); return { block, profile, planned: runs.split(' ').length }; });
const buildLine = (() => { try { return fs.readFileSync(path.join(S, 'dist-main.commit'), 'utf8').trim(); } catch { return '?'; } })();
const commit = buildLine.split(' ')[1] ?? '?';

const fin = (a) => a.filter(Number.isFinite);
const mean = (a0) => { const a = fin(a0); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
const spread = (a0) => { const a = fin(a0); return a.length ? Math.max(...a) - Math.min(...a) : NaN; };
const rng = (a0, d = 1) => { const a = fin(a0); return a.length ? `${Math.min(...a).toFixed(d)}–${Math.max(...a).toFixed(d)}` : '-'; };

// ---------------------------------------------------------------- the block's text file
/** The runs of a block's text file in order: label, start, remarks, the bench's cost lines, the guard's lines. */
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
      cur = { block: h[1], round: Number(h[2]), cfg: h[3], what: h[4], scene: h[5], name: line.slice(3).trim().replace(/[ /]/g, '_'), start: st, guard, invalid: [], notes: [], pics: NaN, idle: null, header: null };
      guard = []; out.runs.push(cur);
      continue;
    }
    if (line.startsWith('# STOP')) { out.stops.push(line.slice(2)); if (cur) cur.invalid.push(line.slice(2)); continue; }
    if (!cur) continue;
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.-]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.pics = +cs[4];
    const ci = line.match(/cost idle\s+(\d+) s: package ([\d.-]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (ci && +ci[1] > 0) cur.idle = { s: +ci[1], pics: +ci[4] };
    const k = line.match(/ kills (\d+) \(warm-up (\d+)/);
    if (k) cur.kills = +k[1];
    if (/^(firefox|chromium|kitty|mudlet) sends \d+ /.test(line)) cur.header = line.slice(0, line.indexOf('  battery') > 0 ? line.indexOf('  battery') : 200);
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
    if (line.startsWith('# NOTE')) cur.notes.push(line.slice(2));
  }
  return out;
}

// ---------------------------------------------------------------- the rules
/** Pages, by time (reduce-102.mjs): per send the times to the commit by rule W and by S3, NaN where there is none. */
function textByTime(d) {
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], Sx = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); Sx.push(NaN); continue; }
    while (ci < commits.length && commits[ci][0] < o) ci++;
    let w = NaN, s = NaN;
    for (let j = ci; j < commits.length && commits[j][0] < o + 200; j++) {
      const c = commits[j]; if (c[0] < o + 3.6) continue;
      const rs = c[2].map(rect);
      if (Number.isNaN(w) && rs.some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000)) w = c[0] - t;
      if (Number.isNaN(s) && P && rs.some(([x, y, ww, hh]) => Math.min(x + ww, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + hh, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30)) s = c[0] - t;
      if (!Number.isNaN(w) && !Number.isNaN(s)) break;
    }
    W.push(w); Sx.push(s);
  }
  return { W, S: Sx };
}
/** A terminal: per send after the first, the first commit of the main surface at or after it, before the next send. */
const firstCommit = (d) => perSend(d).map((s) => s.cs.find((c) => c[0] >= 0)?.[0] ?? NaN);
/** Mudlet (r9 F2): the first commit of the main surface whose damage starts at 0,214 (the text area). */
function mudletText(d) {
  const main = d.all.filter((c) => c[1] === d.main), out = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 2000;
    const c = main.find((x) => x[0] > t && x[0] < until && x[2].some((b) => b.replace(/\s/g, '').startsWith('0,214,')));
    out.push(c ? c[0] - t : NaN);
  }
  return out;
}
/** Commits a second of the main surface in the quiet stretches between sends (m54-numbers.mjs: loaded powwow's 4 Hz redraw). */
function background(d) {
  const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
  let n = 0, ms = 0;
  for (let i = 1; i < d.sends.length - 1; i++) {
    const from = d.sends[i] + 300, to = d.injects?.[i + 1]?.[0] ?? d.sends[i + 1];
    if (!(to > from)) continue;
    ms += to - from; n += main.filter((t) => t >= from && t < to).length;
  }
  return ms > 0 ? (n * 1000) / ms : NaN;
}
const stat = (a) => { const v = fin(a); return { n: v.length, median: q(v, 0.5), p90: q(v, 0.9), late: v.length ? v.filter((x) => x > LATE).length / v.length : NaN }; };
function phase(d, ph) {
  const c = d.costs?.[ph];
  if (c?.length !== 2) return null;
  const s = (c[1].t - c[0].t) / 1000;
  let e = c[1].e.package - c[0].e.package, wrapped = false;
  if (e < 0) { e += RAPL_RANGE; wrapped = true; }
  return { s, W: e / s, cpu: ((c[1].cpu - c[0].cpu) / s) * 100, mm: Number.isFinite(c[1].mm) ? ((c[1].mm - c[0].mm) / s) * 100 : NaN, wrapped };
}
const wxOf = (v) => { const w = v?.w69?.wx; return !w ? null : w.phAll === 0 && !w.page ? 'none' : w.ph ? 'placeholders' : w.page ? 'page' : 'none'; };
const seen = (v) => (v ? {
  weather: v.weather ?? null, canvases: wxOf(v), sky: v.w69?.sky ?? null, clock: v.clock?.period ?? null, clockSync: v.clock?.sync ?? null, blink: v.blink ?? null, panes: v.panes ?? null,
  page: v.w69?.page ?? null, pulsing: v.w69?.pulsing ?? null, pulse: v.w69?.pulse ?? null, groupFills: v.w69?.fills ?? null, timerRows: v.w69?.tmRows ?? null, stones: v.stones ? { n: v.stones.n, timed: v.stones.timed } : null,
  statistics: v.w69?.st ?? null, quiet: v.w69?.quiet ?? null, animations: v.w69?.anims ?? null, trialSwitch: v.w69?.trialLS ?? null,
} : null);

// ---------------------------------------------------------------- the runs
const PAGES = ['firefox0', 'firefox', 'chromium'];
const isPage = (cfg) => cfg.startsWith('firefox') || cfg === 'chromium';
const CHART_SKIES = ['off', 'day', 'night', 'cloudy'];
/** config + what -> the r8 file's client and where (sky for a page, route for a terminal). */
function who(cfg, what) {
  if (isPage(cfg)) return { client: cfg, sky: what, route: null };
  if (cfg === 'mudlet') return { client: what === 'loaded' ? 'mudlet loaded' : 'mudlet', sky: null, route: 'mmapper' };
  if (what === 'direct' || what === 'mmapper' || what === 'mmapper-gmcp') return { client: 'tt++', sky: null, route: what };
  return { client: { loaded: 'tt++ loaded', cockpit: 'cockpit', powwow: 'powwow', 'powwow-loaded': 'powwow loaded' }[what] ?? `kitty ${what}`, sky: null, route: 'mmapper' };
}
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
    const { client, sky, route } = who(lr.cfg, lr.what);
    const page = isPage(lr.cfg);
    const part = page ? (CHART_SKIES.includes(lr.what) ? 'chart' : 'movers') : 'chart';
    const r = {
      block: b.block, profile: b.profile, round: lr.round, name: lr.name, date: (L.date ?? '').slice(0, 10), start: lr.start, commit, part,
      client, scene: lr.what === 'start' ? null : lr.scene, sky, route,
      rule: null, n: 0, median: null, slowTenth: null, lateShare: null, packageW: null, clientCpuPct: null, mmapperCpuPct: null, picturesPerS: r2(lr.pics), keyToWire: null,
      invalid: [...lr.invalid], notes: [...lr.notes], guard: lr.guard,
    };
    const file = path.join(S, b.block, `${lr.name}.json`);
    let d = null;
    if (fs.existsSync(file)) { try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { r.invalid.push(`INVALID: dump unreadable: ${String(e).slice(0, 50)}`); } }
    else if (!r.invalid.some((x) => /no dump/.test(x))) r.invalid.push('INVALID: no dump');
    if (d) {
      try {
        if (lr.what === 'start') {
          const c = phase(d, 'idle');
          r.rule = 'none (the start page at rest: package W over the idle phase)';
          if (c) { r.packageW = r2(c.W); r.clientCpuPct = r2(c.cpu); r.seconds = r2(c.s); if (c.wrapped) r.wrapped = true; }
          r.picturesPerS = r2(lr.idle?.pics);
        } else {
          let lat;
          if (page) {
            const t = textByTime(d);
            const chr = lr.cfg === 'chromium';
            lat = chr ? t.S : t.W; r.rule = chr ? 'S3' : 'W';
            const o = stat(chr ? t.W : t.S);
            r.otherRule = { rule: chr ? 'W' : 'S3', median: r2(o.median), slowTenth: r2(o.p90), n: o.n };
            if (chr) { const s2 = summary(d, 1.5); r.m41Rule = { rule: 'S2 (domOut by index + 1.5 ms)', median: r2(s2.med), slowTenth: r2(s2.p90), n: s2.n }; }
            else { const Wi = []; for (const s of perSend(d)) { const w = s.cs.find((c) => c[0] >= s.dout + 3.6 && c[2] === 'W'); if (w) Wi.push(w[0]); } r.m41Rule = { rule: 'W (domOut by index + 3.6 ms)', median: r2(q(Wi, 0.5)), slowTenth: r2(q(Wi, 0.9)), n: Wi.length }; }
          } else if (lr.cfg === 'mudlet') {
            lat = mudletText(d); r.rule = 'text area (0,214)';
            const o = stat(firstCommit(d)); r.otherRule = { rule: 'first', median: r2(o.median), slowTenth: r2(o.p90), n: o.n };
          } else { lat = firstCommit(d); r.rule = 'first'; }
          const s = stat(lat);
          r.n = s.n; r.sends = d.sends.length - 1; r.median = r2(s.median); r.slowTenth = r2(s.p90);
          if (page) r.lateShare = Number.isFinite(s.late) ? Math.round(s.late * 1000) / 1000 : null;
          r.lat = fin(lat);   // kept for the pooled figures; not written to the JSON
          const c = phase(d, 'sends');
          if (c) { r.packageW = r2(c.W); r.clientCpuPct = r2(c.cpu); r.mmapperCpuPct = r2(c.mm); r.seconds = r2(c.s); if (c.wrapped) r.wrapped = true; }
          const kw = []; for (let i = 1; i < d.sends.length; i++) if (d.enter?.[i] != null && d.injects?.[i]) kw.push(d.injects[i][1] - d.enter[i]);
          r.keyToWire = kw.length ? r2(q(kw, 0.5)) : null;
          if (client.startsWith('powwow')) { const bg = background(d); r.backgroundPerS = r2(bg); r.firstMaybeNotText = Number.isFinite(bg) && Number.isFinite(s.median) ? r2((bg * s.median) / 1000) : null; }
          if (s.n < r.sends * 0.75) r.invalid.push(`INVALID: only ${s.n} of ${r.sends} sends have a commit by the rule`);
        }
      } catch (e) { r.invalid.push(`INVALID: reduction failed: ${String(e).slice(0, 80)}`); }
      if (page) {
        r.verify = { start: seen(d.verify), end: seen(d.verifyEnd) };
        r.canvases = lr.what === 'start' ? null : `${wxOf(d.verify) ?? '?'}→${wxOf(d.verifyEnd) ?? '?'}`;
        r.ua = d.info?.ua ?? null;
        const want = lr.cfg === 'chromium' ? /Chrome\// : /Firefox\//;
        if (lr.what !== 'start' && !want.test(r.ua ?? '')) r.invalid.push(`INVALID: user agent ${String(r.ua).slice(0, 60)}`);
        if (lr.kills !== undefined) r.kills = lr.kills;
      } else if (d.mmapper) r.mmapper = { version: d.mmapper.version, xml: d.mmapper.xml, gmcp: d.mmapper.gmcp };
    }
    // The series' night check (back canvas luma under 62 at both verifies) was set from 8-send smokes and is wrong for
    // a run of 200 sends: a living night grows lighter as its moon crosses (Firefox 31 -> 44-48, Chromium 51-52 ->
    // 66-72), so every Chromium night run got the remark. A night is told from a day by its colour instead: the back
    // canvas's blue minus red is under 40 (nights 19-30 in both browsers, a clear day 58, a cloudy day 47-49), with
    // the game clock's period `night` at both verifies. A run that meets that has the remark waived, and says so.
    {
      const nightRemark = (x) => /the sky's picture is not a night's/.test(x);
      if (r.invalid.some(nightRemark)) {
        const col = [d?.verify, d?.verifyEnd].map((v) => v?.w69?.sky?.back).map((b) => (b && Number.isFinite(b.b) ? b.b - b.r : NaN));
        const per = [d?.verify, d?.verifyEnd].map((v) => v?.clock?.period);
        if (col.every((x) => x < 40) && per.every((x) => x === 'night')) {
          r.waived = r.invalid.filter(nightRemark).map((x) => `${x} -- WAIVED: blue minus red ${col.join(' and ')} (a night's: under 40; a day's is 58), clock night at both verifies`);
          r.invalid = r.invalid.filter((x) => !nightRemark(x));
        }
      }
    }
    runs.push(r);
  }
}
if (!runs.length) { console.error(`no runs under ${S} for ${planFile}`); process.exit(1); }

// ---------------------------------------------------------------- cells
const PROFILES = ['performance', 'balanced'];
const good = (r) => !r.invalid.length && Number.isFinite(r.median);
const where = (r) => r.sky ?? r.route;
function cellOf(profile, client, wh, scene) {
  const rs = runs.filter((r) => r.profile === profile && r.client === client && where(r) === wh && r.scene === scene && good(r)).sort((a, b) => a.round - b.round);
  const pooled = rs.flatMap((r) => r.lat ?? []);
  return {
    runs: rs.length, medians: rs.map((r) => r.median), slowTenths: rs.map((r) => r.slowTenth), packageW: rs.map((r) => r.packageW), clientCpuPct: rs.map((r) => r.clientCpuPct),
    picturesPerS: rs.map((r) => r.picturesPerS), lateShares: rs.map((r) => r.lateShare),
    median: r2(mean(rs.map((r) => r.median))), slowTenth: r2(mean(rs.map((r) => r.slowTenth))),
    lateShare: rs.length && rs[0].lateShare !== null && pooled.length ? Math.round((pooled.filter((x) => x > LATE).length / pooled.length) * 1000) / 1000 : null,
    watts: r2(mean(rs.map((r) => r.packageW))), m41RuleMedian: r2(mean(rs.map((r) => r.m41Rule?.median ?? NaN))), m41RuleSlowTenth: r2(mean(rs.map((r) => r.m41Rule?.slowTenth ?? NaN))),
    _rs: rs, _pooled: pooled,
  };
}
const TERMS = [['tt++', 'direct'], ['tt++', 'mmapper'], ['mudlet', 'mmapper'], ['tt++', 'mmapper-gmcp'], ['tt++ loaded', 'mmapper'], ['mudlet loaded', 'mmapper'], ['cockpit', 'mmapper'], ['powwow', 'mmapper'], ['powwow loaded', 'mmapper']];
const skiesRun = CHART_SKIES.filter((s) => runs.some((r) => r.sky === s));
const table = {}, full = {};
for (const p of PROFILES) {
  table[p] = {}; full[p] = {};
  const put = (c, w, sc) => { const x = cellOf(p, c, w, sc); if (!x.runs && !runs.some((r) => r.profile === p && r.client === c && where(r) === w && r.scene === sc)) return; full[p][`${c} ${w} ${sc}`] = x; const { _rs, _pooled, ...pub } = x; table[p][`${c} ${w} ${sc}`] = pub; };
  for (const c of PAGES) for (const s of skiesRun) for (const sc of ['u', 'c']) put(c, s, sc);
  for (const [c, rt] of TERMS) for (const sc of ['u', 'c']) put(c, rt, sc);
}
const C = (p, c, w, sc) => full[p]?.[`${c} ${w} ${sc}`] ?? null;
/** r9's rule on two cells; d = a − b. */
function versus(a, b, k = 'median') {
  if (!a?.runs || !b?.runs) return null;
  const d = a[k] - b[k], arr = k === 'median' ? 'medians' : 'slowTenths';
  const sa = spread(a[arr]), sb = spread(b[arr]);
  return { delta: r2(d), different: Math.abs(d) >= 1 && Math.abs(d) > sa && Math.abs(d) > sb, spreads: [r2(sa), r2(sb)] };
}
const SKIES3 = skiesRun.filter((s) => s !== 'off');
const slowest = (p, c, sc) => { let best = null; for (const s of SKIES3) { const x = C(p, c, s, sc); if (x?.runs && (!best || x.median > best.cell.median)) best = { sky: s, cell: x }; } return best; };
const pick = (x, extra = {}) => (x?.runs ? { median: x.median, slowTenth: x.slowTenth, medians: x.medians, slowTenths: x.slowTenths, runs: x.runs, lateShare: x.lateShare, watts: x.watts, ...extra } : null);
const row = (label, f) => ({ label, u: f('u'), c: f('c') });
const chartFor = (p) => [
  row('tt++ through MMapper', (sc) => pick(C(p, 'tt++', 'mmapper', sc))),
  row('Mudlet through MMapper', (sc) => pick(C(p, 'mudlet', 'mmapper', sc))),
  row('Firefox, instant paint, weather off', (sc) => pick(C(p, 'firefox0', 'off', sc))),
  row('Firefox, instant paint, weather on', (sc) => { const s = slowest(p, 'firefox0', sc); return s && pick(s.cell, { sky: s.sky }); }),
  row('Firefox, weather off', (sc) => pick(C(p, 'firefox', 'off', sc))),
  row('Firefox, weather on', (sc) => { const s = slowest(p, 'firefox', sc); return s && pick(s.cell, { sky: s.sky }); }),
  row('Chromium, weather off', (sc) => pick(C(p, 'chromium', 'off', sc))),
  row('Chromium, weather on', (sc) => { const s = slowest(p, 'chromium', sc); return s && pick(s.cell, { sky: s.sky }); }),
  row('tt++ direct (reference)', (sc) => pick(C(p, 'tt++', 'direct', sc))),
  row('MUME Cockpit (tt++ + Lua + tmux) through MMapper', (sc) => pick(C(p, 'cockpit', 'mmapper', sc))),
  row('powwow through MMapper', (sc) => pick(C(p, 'powwow', 'mmapper', sc))),
  row('powwow through MMapper, loaded', (sc) => pick(C(p, 'powwow loaded', 'mmapper', sc))),
  row('tt++ through MMapper, GMCP on (the loaded rows\' reference)', (sc) => pick(C(p, 'tt++', 'mmapper-gmcp', sc))),
  row('tt++ through MMapper, loaded', (sc) => pick(C(p, 'tt++ loaded', 'mmapper', sc))),
  row('Mudlet through MMapper, loaded', (sc) => pick(C(p, 'mudlet loaded', 'mmapper', sc))),
];
// The verdicts M42 and M54 gave, in this series: loaded against bare, Cockpit and powwow against tt++.
const PAIRS = [['tt++ loaded', 'mmapper', 'tt++', 'mmapper-gmcp', 'tt++ loaded vs tt++'], ['mudlet loaded', 'mmapper', 'mudlet', 'mmapper', 'mudlet loaded vs mudlet'], ['cockpit', 'mmapper', 'tt++', 'mmapper-gmcp', 'cockpit vs tt++'],
  ['powwow loaded', 'mmapper', 'powwow', 'mmapper', 'powwow loaded vs powwow'], ['powwow', 'mmapper', 'tt++', 'mmapper-gmcp', 'powwow vs tt++'], ['powwow loaded', 'mmapper', 'tt++', 'mmapper-gmcp', 'powwow loaded vs tt++'], ['tt++', 'mmapper-gmcp', 'tt++', 'mmapper', 'tt++ with GMCP vs tt++ without']];
const verdicts = {};
for (const p of PROFILES) {
  verdicts[p] = {};
  for (const [c1, w1, c2, w2, name] of PAIRS) for (const sc of ['u', 'c']) {
    const m = versus(C(p, c1, w1, sc), C(p, c2, w2, sc)), t = versus(C(p, c1, w1, sc), C(p, c2, w2, sc), 'slowTenth');
    if (m && t) verdicts[p][`${name} ${sc}`] = { median: m.different, slowTenth: t.different, deltaMedian: m.delta, deltaSlowTenth: t.delta };
  }
}

// ---------------------------------------------------------------- tables
const lines = [];
const P = (s = '') => lines.push(s);
const dates = [...new Set(runs.map((r) => r.date))].join(', ');
const times = runs.map((r) => r.start).filter(Boolean);
P(`# M69 (stage 102): the report's figures on the final product`);
P(`build: ${buildLine}; stage dir ${S}; plan ${path.basename(planFile)}; blocks with runs: ${blocksSeen.length} of ${plan.length}; date ${dates}; first run ${times[0] ?? '-'}, last ${times[times.length - 1] ?? '-'}`);
const inv = runs.filter((r) => r.invalid.length);
P(`runs: ${runs.length} of ${planned} planned; with an INVALID or STOP remark (left out of every cell): ${inv.length}; RAPL counter wraps corrected: ${runs.filter((r) => r.wrapped).length}`);
for (const r of inv) P(`- ${r.name}: ${r.invalid.join(' | ').slice(0, 400)}`);
const waived = runs.filter((r) => r.waived?.length);
P(`runs whose night-picture remark was waived by the colour rule (m69-numbers.mjs; kept in the cells): ${waived.length}${waived.map((r) => `\n- ${r.name}: ${r.waived.join(' | ').slice(0, 300)}`).join('')}`);
const busy = runs.filter((r) => r.guard.some((g) => /BUSY/.test(g)));
P(`guard: ${runs.length - busy.length} runs started on a first OK look; ${busy.length} waited${busy.map((r) => `\n- ${r.name}: ${r.guard.filter((g) => /BUSY/.test(g)).join(' ; ')}`).join('')}`);
if (stops.length) P(`STOP lines:\n${stops.map((s) => `- ${s}`).join('\n')}`);
if (aborted.length) P(`blocks run again after a STOP (the first try kept aside, not reduced): ${aborted.join(', ')}`);
const notes = runs.filter((r) => r.notes.length);
if (notes.length) P(`NOTE lines: ${notes.length} runs${[...new Set(notes.flatMap((r) => r.notes.map((n) => n.slice(0, 90))))].map((n) => `\n- ${n} (${notes.filter((r) => r.notes.some((x) => x.startsWith(n.slice(0, 60)))).length} runs)`).join('')}`);

const cellLine = (x) => (x?.runs ? `${x.median.toFixed(1)} (${rng(x.medians)}) | ${x.slowTenth.toFixed(1)} | ${x.lateShare === null ? '-' : (x.lateShare * 100).toFixed(0) + ' %'} | ${r1(x.watts)} (${rng(x.packageW)}) | ${x.runs}` : '- | - | - | - | 0');
for (const p of PROFILES) {
  if (!Object.keys(full[p]).length) continue;
  P(`\n## ${p}: per cell, mean of the run medians (range) | mean slow tenth | later than ${LATE} ms (pooled sends) | package W mean (range) | runs`);
  P('| client | where | text on its own (u) | reply to a typed command (c) |'); P('|---|---|---|---|');
  for (const c of PAGES) for (const s of skiesRun) P(`| ${c} | ${s} | ${cellLine(C(p, c, s, 'u'))} | ${cellLine(C(p, c, s, 'c'))} |`);
  for (const [c, rt] of TERMS) if (C(p, c, rt, 'u') || C(p, c, rt, 'c')) P(`| ${c} | ${rt} | ${cellLine(C(p, c, rt, 'u'))} | ${cellLine(C(p, c, rt, 'c'))} |`);
  P(`\npictures a second and the weather canvases (start→end of each run), ${p}:`);
  for (const c of PAGES) for (const s of skiesRun) for (const sc of ['u', 'c']) { const x = C(p, c, s, sc); if (x?.runs) P(`- ${c} ${s} ${sc}: ${x.picturesPerS.map((v) => r1(v)).join(', ')} /s${s === 'off' ? '' : `; canvases ${x._rs.map((r) => r.canvases).join(', ')}; back luma ${x._rs.map((r) => `${r.verify?.start?.sky?.back?.luma ?? '?'}→${r.verify?.end?.sky?.back?.luma ?? '?'}`).join(', ')}`}`); }
}
const vs = (label, a, b) => {
  const m = versus(a, b), t = versus(a, b, 'slowTenth');
  if (!m) return `- ${label}: -`;
  return `- ${label}: median ${m.delta >= 0 ? '+' : ''}${m.delta.toFixed(1)} ms (${m.different ? 'different' : 'level'}; ${a.median.toFixed(1)} [${rng(a.medians)}] against ${b.median.toFixed(1)} [${rng(b.medians)}]), slow tenth ${t.delta >= 0 ? '+' : ''}${t.delta.toFixed(1)} (${t.different ? 'different' : 'level'}; ${a.slowTenth.toFixed(1)} against ${b.slowTenth.toFixed(1)})${Number.isFinite(a.watts) && Number.isFinite(b.watts) ? `, W ${(a.watts - b.watts >= 0 ? '+' : '') + (a.watts - b.watts).toFixed(2)}` : ''}`;
};
const BN = { firefox0: 'Firefox instant paint', firefox: 'Firefox as installed', chromium: 'Chromium' }, SN = { u: 'text', c: 'typed' };
for (const p of PROFILES) {
  if (!Object.keys(full[p]).length) continue;
  P(`\n## ${p}: the comparisons (a − b; "different" by r9: 1 ms or more and more than either side's run spread)`);
  P('each browser (weather off; then its slowest sky) against tt++ through MMapper and Mudlet:');
  for (const c of PAGES) for (const sc of ['u', 'c']) {
    P(vs(`${BN[c]} off − tt++ (${SN[sc]})`, C(p, c, 'off', sc), C(p, 'tt++', 'mmapper', sc)));
    P(vs(`${BN[c]} off − Mudlet (${SN[sc]})`, C(p, c, 'off', sc), C(p, 'mudlet', 'mmapper', sc)));
    const s = slowest(p, c, sc);
    if (s) { P(vs(`${BN[c]} ${s.sky} (slowest sky) − tt++ (${SN[sc]})`, s.cell, C(p, 'tt++', 'mmapper', sc))); P(vs(`${BN[c]} ${s.sky} (slowest sky) − Mudlet (${SN[sc]})`, s.cell, C(p, 'mudlet', 'mmapper', sc))); }
  }
  P('instant paint against as installed:');
  for (const s of skiesRun) for (const sc of ['u', 'c']) P(vs(`firefox0 − firefox, ${s} (${SN[sc]})`, C(p, 'firefox0', s, sc), C(p, 'firefox', s, sc)));
  P('weather on against off, per browser:');
  for (const c of PAGES) for (const s of SKIES3) for (const sc of ['u', 'c']) P(vs(`${BN[c]} ${s} − off (${SN[sc]})`, C(p, c, s, sc), C(p, c, 'off', sc)));
  P('Firefox against Chromium:');
  for (const f of ['firefox0', 'firefox']) for (const s of skiesRun) for (const sc of ['u', 'c']) P(vs(`${f} − chromium, ${s} (${SN[sc]})`, C(p, f, s, sc), C(p, 'chromium', s, sc)));
  P('the other clients:');
  P(vs('Mudlet − tt++ (text)', C(p, 'mudlet', 'mmapper', 'u'), C(p, 'tt++', 'mmapper', 'u'))); P(vs('Mudlet − tt++ (typed)', C(p, 'mudlet', 'mmapper', 'c'), C(p, 'tt++', 'mmapper', 'c')));
  P(vs('tt++ direct − tt++ through MMapper (text)', C(p, 'tt++', 'direct', 'u'), C(p, 'tt++', 'mmapper', 'u'))); P(vs('tt++ direct − through MMapper (typed)', C(p, 'tt++', 'direct', 'c'), C(p, 'tt++', 'mmapper', 'c')));
  for (const [c1, w1, c2, w2, name] of PAIRS) for (const sc of ['u', 'c']) P(vs(`${name} (${SN[sc]})`, C(p, c1, w1, sc), C(p, c2, w2, sc)));
  for (const c of ['cockpit', 'powwow']) for (const sc of ['u', 'c']) P(vs(`Firefox instant paint off − ${c} (${SN[sc]})`, C(p, 'firefox0', 'off', sc), C(p, c, 'mmapper', sc)));
}

// M41 (review/r8-final-numbers.json) against this series, the weather-off cells and the terminals.
const m41File = path.join(here, 'review', 'r8-final-numbers.json');
const m41Diffs = [];
if (fs.existsSync(m41File)) {
  const J = JSON.parse(fs.readFileSync(m41File, 'utf8'));
  P('\n## against M41 (r8-final-numbers.json), mean of run medians / slow tenths: M41 → M69 by the ruler [M69 by M41\'s own rule], Δ by the ruler');
  for (const p of PROFILES) for (const [c, w] of [...PAGES.map((x) => [x, 'off']), ['tt++', 'mmapper'], ['tt++', 'direct'], ['mudlet', 'mmapper'], ...PAGES.flatMap((x) => SKIES3.map((s) => [x, s]))]) for (const sc of ['u', 'c']) {
    const o = J.cells?.[p]?.[`${c} ${w} ${sc}`], x = C(p, c, w, sc);
    if (!o?.runs || !x?.runs) continue;
    const d = x.median - o.median, dt = x.slowTenth - o.slowTenth;
    const big = Math.abs(d) >= 1 || Math.abs(dt) >= 1;
    const item = { profile: p, client: c, where: w, scene: sc, m41: [o.median, o.slowTenth], m69: [x.median, x.slowTenth], m69ByM41Rule: Number.isFinite(x.m41RuleMedian) ? [x.m41RuleMedian, x.m41RuleSlowTenth] : null, delta: [r2(d), r2(dt)], oneMsOrMore: big };
    m41Diffs.push(item);
    P(`- ${p} ${c} ${w} ${sc}: ${o.median.toFixed(1)} / ${o.slowTenth.toFixed(1)} (n${o.runs}) → ${x.median.toFixed(1)} / ${x.slowTenth.toFixed(1)} (n${x.runs})${item.m69ByM41Rule ? ` [${r1(x.m41RuleMedian)} / ${r1(x.m41RuleSlowTenth)}]` : ''}: Δ ${d >= 0 ? '+' : ''}${d.toFixed(1)} / ${dt >= 0 ? '+' : ''}${dt.toFixed(1)}${big ? '  <-- 1 ms or more' : ''}`);
  }
}

// ---------------------------------------------------------------- the movers and the facts
// Seeded resampling (reduce-102.mjs), so the intervals are the same on every reduce.
function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const qs = (s, p) => { const h = (s.length - 1) * p, lo = Math.floor(h); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (h - lo); };
const st3 = (arr) => { const s = Float64Array.from(arr).sort(); let n = 0; for (const x of s) if (x > LATE) n++; return [qs(s, 0.5), qs(s, 0.9), n / s.length]; };
const draw = (arr, rnd) => { const o = new Float64Array(arr.length); for (let i = 0; i < o.length; i++) o[i] = arr[Math.floor(rnd() * arr.length)]; return o; };
/** 95 % intervals of b − a for the median, p90 and late share; byRun: resample the runs first, then their sends. */
function boot(a, b, byRun, reps = 10000) {
  const rnd = rngOf(69);
  const pickS = (side) => {
    if (!byRun) return draw(side.pooled, rnd);
    const parts = []; for (let i = 0; i < side.runs.length; i++) parts.push(draw(side.runs[Math.floor(rnd() * side.runs.length)], rnd));
    const o = new Float64Array(parts.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of parts) { o.set(x, k); k += x.length; }
    return o;
  };
  const d = [[], [], []];
  for (let i = 0; i < reps; i++) { const x = st3(pickS(a)), y = st3(pickS(b)); for (let k = 0; k < 3; k++) d[k].push(y[k] - x[k]); }
  return d.map((v) => { const s = Float64Array.from(v).sort(); return [qs(s, 0.025), qs(s, 0.975)]; });
}
const ci = ([lo, hi], d = 1, k = 1) => `[${(lo * k).toFixed(d)}, ${(hi * k).toFixed(d)}]`;
const mover = (client, wh) => { const x = cellOf('balanced', client, wh, 'u'); return { ...x, runsLat: x._rs.map((r) => r.lat), pooled: x._pooled }; };
const facts = {};
const fact = (k, v, what) => { facts[k] = { v, what }; };
const ID = { firefox0: 'ffi', firefox: 'ff', chromium: 'cr' };
const span = `${dates}${times.length ? `, ${times[0]}–${times[times.length - 1]}` : ''}`;
fact('m69.build', commit, `M69: the build every figure of the series was measured on: a plain production build of main (${buildLine}), version 0.32.0, no bench hooks, no trial switch`);
fact('m69.date', dates, `M69's runs (${span}), one sitting; mains, unlocked, headed on workspace 9; Firefox 161 and Chromium 158 (the system's), fresh profiles`);
fact('m69.runs', [runs.length, inv.length], `M69: runs made, and runs left out for an INVALID or STOP remark; the chart part four runs a cell and profile (two for Cockpit, powwow and the loaded profiles), ABBA by profile`);
P('\n## movers (balanced): mean of the run medians (range) | mean slow tenth | later than 20 ms | package W | pictures/s | runs');
for (const [wh, title] of [['timers', 'a timer pulsing and group bars sliding (weather off)'], ['stats', 'kills sliding into the Statistics pane (weather off)']]) {
  for (const c of PAGES) {
    const x = mover(c, wh);
    if (!x.runs) continue;
    P(`- ${BN[c]}, ${title}: ${x.median.toFixed(1)} (${rng(x.medians)}) | ${x.slowTenth.toFixed(1)} | ${(x.lateShare * 100).toFixed(0)} % | ${r1(x.watts)} | ${x.picturesPerS.map(r1).join(', ')} | ${x.runs}${wh === 'timers' ? ` | pulsing at the verifies ${x._rs.map((r) => `${r.verify?.start?.pulsing}→${r.verify?.end?.pulsing}`).join(', ')}` : ` | pane's kills at the end ${x._rs.map((r) => r.verify?.end?.statistics?.count ?? '?').join(', ')}; slide animations in the probe ${x._rs.map((r) => JSON.stringify(r.verify?.end?.statistics?.anims ?? {})).join(' ')}`}`);
    const still = cellOf('balanced', c, 'off', 'u');
    fact(`m69.${wh}.${ID[c]}`, [x.median, x.slowTenth], `M69, ${BN[c]}, balanced, text on its own while ${wh === 'timers' ? 'one spell timer pulses (the Pulse signal, a 60 s buff) and a group-mate\'s bars slide 3 times a second' : 'a kill slides into the Statistics pane (a kill from the server 530 ms before every reply)'}, the weather off: [mean of ${x.runs} run medians (${rng(x.medians)}), mean slow tenth], ms; ${(x.lateShare * 100).toFixed(0)} % later than 20 ms; ${r1(x.watts)} W; ${r1(mean(x.picturesPerS))} pictures a second${still.runs ? `; the still page in the same series (weather off, balanced): ${still.median.toFixed(1)} / ${still.slowTenth.toFixed(1)}` : ''}; rule ${c === 'chromium' ? 'S3' : 'W'}`);
  }
}
P('\n## the second Firefox setting (gfx.vsync.compositor.unobserve-count 0) against Firefox as installed, balanced, text on its own, rule W');
for (const [wh, sky] of [['tipday', 'a living day'], ['tipnight', 'a living night']]) {
  const a = mover('firefox', wh), b = mover('firefoxu', wh);
  if (!a.runs || !b.runs) continue;
  const m = versus(b, a), t = versus(b, a, 'slowTenth');
  const A = { pooled: a.pooled, runs: a.runsLat }, B = { pooled: b.pooled, runs: b.runsLat };
  const bp = boot(A, B, false), br = boot(A, B, true);
  const lateD = (b.lateShare - a.lateShare) * 100;
  P(`- ${sky}: as installed ${a.median.toFixed(1)} (${rng(a.medians)}) / ${a.slowTenth.toFixed(1)}, late ${(a.lateShare * 100).toFixed(0)} %, ${r1(a.watts)} W → with the setting ${b.median.toFixed(1)} (${rng(b.medians)}) / ${b.slowTenth.toFixed(1)}, late ${(b.lateShare * 100).toFixed(0)} %, ${r1(b.watts)} W; n ${a.runs} + ${b.runs}`);
  P(`  run medians ${m.delta >= 0 ? '+' : ''}${m.delta.toFixed(1)} ms (${m.different ? 'different' : 'level'} by r9), slow tenth ${t.delta >= 0 ? '+' : ''}${t.delta.toFixed(1)} (${t.different ? 'different' : 'level'}); pooled sends: median ${(q(b.pooled, 0.5) - q(a.pooled, 0.5)).toFixed(1)} ms, 95 % ${ci(bp[0])}; p90 ${(q(b.pooled, 0.9) - q(a.pooled, 0.9)).toFixed(1)}, ${ci(bp[1])}; late ${lateD.toFixed(1)} points, ${ci(bp[2], 1, 100)}; runs as the unit: median ${ci(br[0])}, p90 ${ci(br[1])}, late ${ci(br[2], 1, 100)} points; W ${(b.watts - a.watts).toFixed(2)}`);
  P(`  canvases: as installed ${a._rs.map((r) => r.canvases).join(', ')}; with the setting ${b._rs.map((r) => r.canvases).join(', ')}`);
  fact(`m69.tip.${wh.slice(3)}`, [a.median, b.median], `M69, Firefox as installed, gfx.vsync.compositor.unobserve-count default -> 0, balanced, the default page under ${sky} (the sky free), text on its own, rule W: mean of ${a.runs} + ${b.runs} run medians, ms (${rng(a.medians)} -> ${rng(b.medians)}): ${m.delta >= 0 ? '+' : ''}${m.delta.toFixed(1)}, ${m.different ? 'different' : 'level'} by r9; bootstrap 95 % of the difference of the pooled medians ${ci(bp[0])} (runs as the unit ${ci(br[0])}); slow tenth ${a.slowTenth.toFixed(1)} -> ${b.slowTenth.toFixed(1)} (${ci(bp[1])}; ${ci(br[1])}); later than 20 ms ${(a.lateShare * 100).toFixed(0)} -> ${(b.lateShare * 100).toFixed(0)} %; ${r1(a.watts)} -> ${r1(b.watts)} W; ABBA by arm`);
}
{
  const st = (c) => runs.filter((r) => r.sky === 'start' && r.client === c && !r.invalid.length && Number.isFinite(r.packageW));
  const a = st('firefox'), b = st('firefox0');
  if (a.length || b.length) {
    P('\n## the start page at rest (balanced, the page\'s own sky, no query), package W over the idle phase');
    P(`- Firefox as installed: ${a.map((r) => r.packageW.toFixed(2)).join(', ')} (mean ${r1(mean(a.map((r) => r.packageW)))}); pictures/s ${a.map((r) => r1(r.picturesPerS)).join(', ')}; CPU % ${a.map((r) => r1(r.clientCpuPct)).join(', ')}`);
    P(`- Firefox instant paint: ${b.map((r) => r.packageW.toFixed(2)).join(', ')} (mean ${r1(mean(b.map((r) => r.packageW)))}); pictures/s ${b.map((r) => r1(r.picturesPerS)).join(', ')}; CPU % ${b.map((r) => r1(r.clientCpuPct)).join(', ')}`);
    if (a.length && b.length) fact('m69.start.W', [r2(mean(a.map((r) => r.packageW))), r2(mean(b.map((r) => r.packageW)))], `M69, the start page at rest for ${a[0].seconds ? Math.round(a[0].seconds) : 45} s, balanced, package W (RAPL), [Firefox as installed, Firefox with layout.frame_rate 0], means of ${a.length} and ${b.length} runs (${rng(a.map((r) => r.packageW), 2)}; ${rng(b.map((r) => r.packageW), 2)}); the start sky is the page's own at that hour (no query, nothing frozen), so the figure holds for the sky of that time only`);
  }
}
// The chart's cells as facts for the sentences that quote single figures.
for (const [pk, p] of [['perf', 'performance'], ['bal', 'balanced']]) for (const c of PAGES) for (const s of skiesRun) for (const sc of ['u', 'c']) {
  const x = C(p, c, s, sc);
  if (x?.runs) fact(`m69.${pk}.${ID[c]}.${s}.${sc}`, [x.median, x.slowTenth], `M69, ${p}, ${BN[c]}, ${s === 'off' ? 'the weather off' : s === 'day' ? 'the default page under a living day' : s === 'night' ? 'a living night' : 'living clouds'}, ${sc === 'u' ? 'text on its own' : 'the reply to a typed command'}: [mean of ${x.runs} run medians (${rng(x.medians)}), mean slow tenth], ms; ${(x.lateShare * 100).toFixed(0)} % later than 20 ms; ${r1(x.watts)} W; rule ${c === 'chromium' ? 'S3' : 'W'}`);
}

const md = lines.join('\n') + '\n';
console.log(md);

// ---------------------------------------------------------------- the files
const jsonOut = opt('--json');
if (jsonOut) {
  const out = {
    series: opt('--series') ?? 'M69, stage 102: the report\'s figures measured again on the final product', made: new Date().toISOString(),
    build: `dist-main = ${buildLine} (a plain production build of main, version ${opt('--version') ?? '0.32.0'}: no bench hooks, no trial switch, the sky free)`,
    commit, dates, span,
    rules: { firefox: 'rule W (first whole-window commit >= the output pane\'s DOM mark + 3.6 ms, the mark found by time)', chromium: 'S3 (first output-covering commit >= that mark + 3.6 ms)', terminals: 'first commit after the send', mudlet: 'first commit holding the text area (damage from 0,214; r9 F2)' },
    units: 'ms after the server sends; median and slow tenth (p90) per run (80 sends with the weather off and for the terminals and movers, 200 under a sky; the first dropped); lateShare = the share of replies later than 20 ms; package W and client CPU % during the sends',
    weatherOn: `the slowest of ${SKIES3.join(', ')} by the mean of the runs' medians, per client and scene; the sky is named. The skies live (nothing pins them): day = the clock seeded to 12:00 with the fixture's clear sky, night = the clock seeded to 23:00, cloudy = the server's weather is clouds`,
    verdictRule: 'two rows differ when the mean of the runs\' medians (or slow tenths) differs by >= 1 ms and by more than either row\'s run spread (r9)',
    notes: [
      'client firefox0 = Firefox with layout.frame_rate 0 (instant paint), firefox = as installed, firefoxu = as installed with gfx.vsync.compositor.unobserve-count 0 (movers only)',
      'part chart: sky off | day | night | cloudy (pages), route direct | mmapper | mmapper-gmcp (terminals). route mmapper for tt++ and mudlet is M41\'s row (no GMCP to MMapper); mmapper-gmcp is bare tt++ with GMCP to MMapper as MUME sends it, the reference of tt++ loaded, cockpit and powwow (M42\'s and M54\'s bare row)',
      'part movers (balanced only): sky timers | stats | tipday | tipnight | start; they are in no cell of `cells` and no row of `chart`; their figures are in page/m69-facts.json',
      'm41Rule per page run: the same run reduced by M41\'s own rule (Firefox: rule W with the DOM mark by index; Chromium: S2, 1.5 ms after the mark), for the comparison with review/r8-final-numbers.json only',
      'verify.start / verify.end per page run: what the page showed after the warm-up and after the sends, read from the DOM: canvases = which weather canvases showed (page = the page\'s own pair, placeholders = the worker\'s), sky = the mean colour and luma of the back and front weather canvas drawn small, clock = the game clock\'s period',
      'Cockpit, powwow and the loaded profiles: two runs a profile (blocks 1, 3, 6, 8); everything else four',
    ],
    blocks: blocksSeen, planned, stops, aborted,
    chart: Object.fromEntries(PROFILES.map((p) => [p, chartFor(p)])), cells: table, verdicts, againstM41: m41Diffs,
    runs: runs.map(({ lat, ...r }) => r),
  };
  fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${jsonOut}`);
}
const factsOut = opt('--facts');
if (factsOut) {
  fs.writeFileSync(factsOut, JSON.stringify({
    _readme: [
      'Stage 102, M69: the facts from the series on the final product (series-102-m69.sh, m69-numbers.mjs writes this file; do not edit by hand), in the format of facts-101.json: key -> { v, what }.',
      `Source: ~/.cache/webcockpit-latency/s102c (series-m69.log, series-m69-reduced.txt); every run is in review/m69-numbers.json. Build ${buildLine}.`,
      'Medians are means of the run medians, ms; a pair [a, b] is [median, slow tenth] unless \'what\' says otherwise; Firefox by rule W, Chromium by S3; W = package power (RAPL); Linux / Wayland (Hyprland), 60 Hz, mains.',
    ],
    facts,
  }, null, 1) + '\n');
  console.log(`wrote ${factsOut}`);
}
