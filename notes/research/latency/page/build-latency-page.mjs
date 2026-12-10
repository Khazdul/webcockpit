#!/usr/bin/env node
// Builds public/latency.html (the latency report; since stage 102 every figure on it is from one series on the final
// product, M69: ADR 0192's addendum of 2026-12-10; one chart row, MMapper's own client, from a short series of its own
// the same evening, M70, under a condition checked below: ADR 0192's second addendum), its charts as standalone SVG files (out/, made into PNG by
// render-charts.mjs) and About's RESPONSE TIME text (a few sentences and two rows, Firefox and Chromium; no chart, no
// platform).
//
//   node notes/research/latency/page/build-latency-page.mjs [--numbers FILE] [--numbers70 FILE] [--about] [--check] [--final]
//     --about  print About's RESPONSE TIME text and stop (paste it into src/chrome/frames/about.tsx)
//     --check  run every check, write nothing
//     --final  also refuse pending facts (the regeneration that is published)
//   Any other call writes the page (there is no --help).
//
// Every figure comes from three files and nowhere else:
//   - the series (stage 102, M69): review/m69-numbers.json (or --numbers FILE), written by ../m69-numbers.mjs: every
//     run of every client, the chart's part and the things that move. It is read through one function,
//     loadNumbers(), so a change of its shape is one edit;
//     and M70 (stage 103): review/m70-numbers.json (or --numbers70 FILE), written by ../m70-numbers.mjs in M69's shape
//     and read by the same loadNumbers(): MMapper's own client (who "mmc", the chart's row ⁵) and tt++ through MMapper
//     again. Only "mmc" keys are read from it; its tt++ must read within TIE_MS of M69's in every cell, or the build
//     stops (the condition that lets the row stand beside M69's);
//   - m69-facts.json beside this file, which the same reducer writes: the build prints none of it, and checks every
//     one of its figures against its own reduction of the runs (two reductions of the same runs must agree);
//   - facts-102.json beside this file: what is not a run of the series (the page's name and version, the machine, the
//     clients' versions, the bench's constants, the load's counts) and M67's comparison with the released version.
//     A fact still waiting carries "pending" (and v null): the build lists them, and --final refuses them. A fact
//     the page does not print stops the build.
// The prose holds no figure: it asks for one by its key, and each printed figure sits in a <span data-ref="...">,
// so `grep -o 'data-ref="[^"]*"' public/latency.html` lists them. "Ahead", "behind" and "level" are never typed:
// versus() prints the verdict of the data for the pair (rule: verdict() below), and a sentence that states a
// direction in its own words names what it assumes (assume()), so the build fails when the data no longer carry it.
// It fails too on a digit left in the prose, on chart text that collides or leaves the picture, and when the main
// chart is not the page's first figure, before the short answer (stage 99 goal 4).
// The page is static: no script, inline style, inline SVG, fonts from public/fonts.
// About (src/chrome/frames/about.tsx) must hold exactly the RESPONSE TIME text built here: `--about` prints it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..', '..');
const argv = process.argv.slice(2);
const argOf = (n) => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
const FACTS = JSON.parse(readFileSync(join(here, 'facts-102.json'), 'utf8'));
// The reducer's own facts (m69-numbers.mjs writes the file; nobody edits it): checked against this build's own
// reduction of the runs, further down, and printed nowhere.
const M69_FACTS = JSON.parse(readFileSync(join(here, 'm69-facts.json'), 'utf8')).facts;
const NUMBERS_FILE = argOf('--numbers') ?? join(here, '..', 'review', 'm69-numbers.json');
const NUMBERS70_FILE = argOf('--numbers70') ?? join(here, '..', 'review', 'm70-numbers.json');
const FINAL = argv.includes('--final');
const CHECK_ONLY = argv.includes('--check');
const problems = [];
/** What still waits for a series or a decision: printed on every build, refused by --final. */
const pending = [];
for (const [k, f] of Object.entries(FACTS.facts)) if (f.pending) pending.push(`fact "${k}" (${f.pending})${f.v === null ? ': no value yet' : `: ${JSON.stringify(f.v)} for now`}`);
const used = new Set();

// ---------------------------------------------------------------- the numbers file (one adapter)
/**
 * Reads the series' numbers into the one model the page uses. The file's shape (m69-numbers.mjs):
 *   runs = every run: { block, profile, part: chart | movers, client, sky | route, scene, n, sends, median, slowTenth,
 *          packageW, clientCpuPct, keyToWire, invalid[], waived[]? }
 *   cells[profile]["<client> <where> <scene>"] = { runs, medians[], slowTenths[], median, slowTenth, ... } (chart part)
 *   chart[profile] = [{ label, u, c }]  (checked against our own reduction, not used)
 *   verdicts[profile]["<a> vs <b> <scene>"] = { median, slowTenth: whether they differ by r9 } (checked, not used)
 * profile: performance | balanced; client: firefox0 (layout.frame_rate 0), firefox, firefoxu (unobserve-count 0, the
 * second setting's arm), chromium, tt++, tt++ loaded, mudlet, mudlet loaded, cockpit, powwow, powwow loaded;
 * where: off | day | night | cloudy (the pages' skies), direct | mmapper | mmapper-gmcp (the terminals), and the
 * movers' states timers | stats | tipday | tipnight | start (balanced only).
 * Returns { meta, cell(profile, client, where, scene) -> Cell | null, ... }, Cell = { runs, medians, slowTenths,
 * packageW, cpu, keyToWire, median, slowTenth (the means of the runs'), sent (replies a run, the first counted in),
 * missing (the most replies of a run that the rule found no picture for) }. A run with an INVALID or STOP remark is
 * in no cell; a run whose remark the reducer waived (the Chromium nights, told by colour and clock) is.
 */
function loadNumbers(file) {
  if (!existsSync(file)) throw new Error(`no numbers file at ${file} (the series writes it: ../m69-numbers.mjs --json ...)`);
  const J = JSON.parse(readFileSync(file, 'utf8'));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const fin = (a) => (a ?? []).filter((x) => Number.isFinite(x));
  const runs = J.runs ?? [];
  const ok = (r) => !r.invalid?.length;
  const where = (r) => r.sky ?? r.route;
  const cell = (profile, client, wh, scene) => {
    const rs = runs.filter((r) => r.profile === profile && r.client === client && where(r) === wh && r.scene === scene && ok(r) && Number.isFinite(r.median)).sort((a, b) => a.block.localeCompare(b.block));
    if (!rs.length) return null;
    const medians = rs.map((r) => r.median), slowTenths = rs.map((r) => r.slowTenth);
    // The file's own cell must agree (the chart's part; the movers are in no cell of the file: m69-facts.json).
    const x = J.cells?.[profile]?.[`${client} ${wh} ${scene}`];
    if (rs[0].part === 'chart' && !x) problems.push(`the numbers file has runs but no cell for "${profile} ${client} ${wh} ${scene}"`);
    if (x && (x.runs !== rs.length || Math.abs(x.median - mean(medians)) > 0.01 || Math.abs(x.slowTenth - mean(slowTenths)) > 0.01)) problems.push(`the numbers file's cell "${profile} ${client} ${wh} ${scene}" disagrees with its runs`);
    return {
      runs: rs.length, medians, slowTenths, packageW: fin(rs.map((r) => r.packageW)), cpu: fin(rs.map((r) => r.clientCpuPct)), keyToWire: fin(rs.map((r) => r.keyToWire)),
      median: mean(medians), slowTenth: mean(slowTenths), sent: [...new Set(rs.map((r) => r.sends + 1))], missing: Math.max(...rs.map((r) => r.sends - r.n)),
    };
  };
  const start = (client) => fin(runs.filter((r) => where(r) === 'start' && r.client === client && ok(r)).map((r) => r.packageW));
  const timed = runs.filter((r) => where(r) !== 'start');
  return {
    meta: {
      stub: J.STUB ?? null, series: J.series, made: J.made, build: J.build, commit: J.commit, date: J.dates,
      runs: runs.length, invalid: runs.filter((r) => !ok(r)).length,
      chartRuns: runs.filter((r) => r.part === 'chart').length, startRuns: runs.length - timed.length,
      // The chart's blocks in order, by their power profile: "pbbppbbp".
      blockOrder: [...new Set(runs.filter((r) => r.part === 'chart').map((r) => r.block))].sort().map((b) => runs.find((r) => r.block === b).profile[0]).join(''),
      missing: Math.max(...timed.map((r) => r.sends - r.n)),
      // The first and the last run's start ("HH:MM:SS", one day) and the MMapper versions the runs record.
      first: runs.map((r) => r.start).sort()[0], last: runs.map((r) => r.start).sort().at(-1),
      mmapper: [...new Set(runs.filter((r) => r.mmapper).map((r) => r.mmapper.version))],
    },
    cell, start,
    fileChart: J.chart ?? null,
    verdicts: J.verdicts ?? {},
  };
}
const N = loadNumbers(NUMBERS_FILE);
// M70: MMapper's own client (stage 103), the same adapter. Its own verdicts and againstM69 are not read: the
// condition below is this build's own reduction of both files.
const N70 = loadNumbers(NUMBERS70_FILE);
const DRAFT = N.meta.stub !== null || N70.meta.stub !== null;

// ---------------------------------------------------------------- keys
// A measurement key: "<profile>.<who>.<where>.<scene>", e.g. perf.ffi.off.u, bal.tt.mm.c, perf.cr.on.u.
//   profile perf | bal
//   who     ffi (Firefox, instant paint) | ff (Firefox as installed) | ffu (as installed with the second setting; the
//           movers' tip states only) | cr (Chromium) | tt (tt++) | ttl (tt++ with a load) | mud (Mudlet) | mudl (Mudlet
//           with a load) | ck (MUME Cockpit for the terminal) | pw, pwl (powwow bare and with a load) | mmc (MMapper's
//           own client, its Client Panel: from M70, every other who from M69)
//   where   off | day | night | cloudy | on (the sky with the slowest tenth of the three, for that row and scene)
//           | mm (through MMapper) | direct | gmcp (through MMapper, taking GMCP: the reference of ck, ttl, pw, pwl)
//           | timers | stats | tipday | tipnight (things that move: bal, scene u only)
//   scene   u (text on its own) | c (the reply to the player's own command)
const PROFILE = { perf: 'performance', bal: 'balanced' };
const WHO = { ffi: 'firefox0', ff: 'firefox', ffu: 'firefoxu', cr: 'chromium', tt: 'tt++', ttl: 'tt++ loaded', mud: 'mudlet', mudl: 'mudlet loaded', ck: 'cockpit', pw: 'powwow', pwl: 'powwow loaded', mmc: 'mmapper client' };
/** The one who read from M70; the rest are M69's. */
const FROM70 = new Set(['mmc']);
const WHERE = { mm: 'mmapper', direct: 'direct', gmcp: 'mmapper-gmcp', off: 'off', day: 'day', night: 'night', cloudy: 'cloudy', timers: 'timers', stats: 'stats', tipday: 'tipday', tipnight: 'tipnight' };
// The three skies of the series. They live: nothing holds them still (the page's own clock set to noon or to an hour
// before midnight and left to run; the clouds from the server's weather sign).
const SKIES = ['day', 'night', 'cloudy'];
const SKY_NAME = { day: 'a day sky', night: 'a night sky', cloudy: 'a cloudy sky', off: 'weather off' };
const memo = new Map();
/** A measurement by its key; the build stops on a key the numbers do not hold. */
function M(key) {
  used.add(key);
  if (memo.has(key)) return memo.get(key);
  const [p, who, where, scene] = key.split('.');
  if (!PROFILE[p] || !WHO[who] || !(where === 'on' || WHERE[where]) || !['u', 'c'].includes(scene)) throw new Error(`not a measurement key: "${key}"`);
  let m;
  if (where === 'on') {
    // "Weather on": the slowest of the three skies by the slow tenth (review r9 F3: the weather's cost is in the
    // tail; the reducer's own chart picks by the median, which is why its weather-on rows are not compared below).
    let best = null;
    for (const s of SKIES) { const x = N.cell(PROFILE[p], WHO[who], s, scene); if (x && (!best || x.slowTenth > best.slowTenth)) best = { ...x, sky: s }; }
    m = best;
  } else m = (FROM70.has(who) ? N70 : N).cell(PROFILE[p], WHO[who], WHERE[where], scene);
  if (!m) throw new Error(`the numbers file has no runs for "${key}"`);
  memo.set(key, m);
  return m;
}
function F(key) {
  const f = FACTS.facts[key];
  if (!f) throw new Error(`facts-102.json has no fact "${key}"`);
  if (f.v === null) throw new Error(`the fact "${key}" is pending (${f.pending})`);
  used.add(`fact:${key}`);
  return f.v;
}

// The reducer's facts against this build's own reduction: every key of m69-facts.json is one of these.
{
  const near = (a, b, what) => { if (!(Math.abs(a - b) <= 0.011)) problems.push(`m69-facts.json and the runs disagree on ${what}: ${a} against ${b.toFixed(2)}`); };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const SHORT = Object.fromEntries(Object.entries(WHO).map(([k, v]) => [k, v]));
  for (const [k, f] of Object.entries(M69_FACTS)) {
    let m;
    if ((m = /^m69\.(perf|bal)\.(\w+)\.(\w+)\.([uc])$/.exec(k)) && SHORT[m[2]] && WHERE[m[3]]) {
      const c = N.cell(PROFILE[m[1]], SHORT[m[2]], WHERE[m[3]], m[4]);
      if (!c) problems.push(`m69-facts.json has "${k}" but the numbers file has no such runs`);
      else { near(f.v[0], c.median, k); near(f.v[1], c.slowTenth, k); }
    } else if ((m = /^m69\.(timers|stats)\.(ffi|ff|cr)$/.exec(k))) {
      const c = N.cell('balanced', SHORT[m[2]], m[1], 'u');
      near(f.v[0], c.median, k); near(f.v[1], c.slowTenth, k);
    } else if ((m = /^m69\.tip\.(day|night)$/.exec(k))) {
      near(f.v[0], N.cell('balanced', 'firefox', `tip${m[1]}`, 'u').median, k); near(f.v[1], N.cell('balanced', 'firefoxu', `tip${m[1]}`, 'u').median, k);
    } else if (k === 'm69.start.W') { near(f.v[0], mean(N.start('firefox')), k); near(f.v[1], mean(N.start('firefox0')), k); }
    else if (k === 'm69.runs') { if (f.v[0] !== N.meta.runs || f.v[1] !== N.meta.invalid) problems.push(`m69-facts.json says ${f.v} runs, the numbers file ${N.meta.runs} (${N.meta.invalid} left out)`); }
    else if (k === 'm69.date') { if (f.v !== N.meta.date) problems.push(`m69-facts.json's date ${f.v} is not the numbers file's ${N.meta.date}`); }
    else if (k === 'm69.build') { if (f.v !== N.meta.commit) problems.push(`m69-facts.json's build ${f.v} is not the numbers file's ${N.meta.commit}`); }
    else problems.push(`m69-facts.json has a fact this build does not check: "${k}"`);
  }
}

// M70 beside M69 (stage 103, ADR 0192's addendum of 2026-12-10): MMapper's own client may stand on M69's charts only
// while the tt++ through MMapper that M70 ran again reads as M69's, within TIE_MS, for every profile and scene, in the
// typical reply and the slowest tenth; and while M70 is of the same day, after M69, on the same bench in the same turns.
const TIE_MS = 0.5;
const tie70 = [];
for (const profile of Object.values(PROFILE)) for (const sc of ['u', 'c']) {
  const a = N.cell(profile, 'tt++', 'mmapper', sc), b = N70.cell(profile, 'tt++', 'mmapper', sc);
  if (!a || !b) { problems.push(`M70 beside M69: no tt++ through MMapper for ${profile} ${sc} in ${a ? 'M70' : 'M69'}`); continue; }
  for (const which of ['median', 'slowTenth']) {
    const d = b[which] - a[which];
    tie70.push(Math.abs(d));
    if (!(Math.abs(d) <= TIE_MS)) problems.push(`M70 beside M69: tt++ through MMapper, ${profile} ${sc} (${which}), reads ${d.toFixed(2)} ms from M69's (more than ${TIE_MS}): MMapper's own client may not stand on M69's charts`);
  }
}
/** The largest difference of the check, rounded up to a tenth: "within 0.2 ms". */
const TIE70 = Math.ceil(Math.max(...tie70) * 10 - 1e-9) / 10;
if (N70.meta.date !== N.meta.date) problems.push(`M70 (${N70.meta.date}) is not of M69's day (${N.meta.date}): the page says "the same evening"`);
if (!(N70.meta.first > N.meta.last)) problems.push(`M70's first run (${N70.meta.first}) is not after M69's last (${N.meta.last}): the page says "afterwards"`);
if (N70.meta.blockOrder !== N.meta.blockOrder) problems.push(`M70's blocks are "${N70.meta.blockOrder}", M69's "${N.meta.blockOrder}": the page says the same turns`);
if (N70.meta.mmapper.join() !== `v${FACTS.facts['ver.mmapper'].v}` || N.meta.mmapper.join() !== `v${FACTS.facts['ver.mmapper'].v}`) problems.push(`MMapper versions: M69 ${N.meta.mmapper}, M70 ${N70.meta.mmapper}, the fact ver.mmapper ${FACTS.facts['ver.mmapper'].v}`);

// ---------------------------------------------------------------- formatting
const f1 = (v) => v.toFixed(1);
const lohi = (a) => [Math.min(...a), Math.max(...a)];
const rng = ([a, b], sep = '–') => (f1(a) === f1(b) ? f1(a) : `${f1(a)}${sep}${f1(b)}`);
const whole = ([a, b], sep = ' to ') => (Math.round(a) === Math.round(b) ? `${Math.round(a)}` : `${Math.round(a)}${sep}${Math.round(b)}`);
const half = (v) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 2) / 2);
const meanOf = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const span = (ref, s) => `<span data-ref="${ref}">${s}</span>`;
/** Prose: the typical reply (the mean of the runs' medians), "6.2". */
const typ = (k) => span(`m:${k}:median`, f1(M(k).median));
/** Prose: the slowest tenth. */
const p90 = (k) => span(`m:${k}:slowTenth`, f1(M(k).slowTenth));
/** Prose: "about 6". */
const about = (k, which = 'median') => span(`m:${k}:${which}`, `about ${Math.round(M(k)[which])}`);
/** Prose: the processor's power during a measurement's sends, W, the mean of its runs. */
const watts = (k) => { const w = M(k).packageW; if (!w.length) throw new Error(`no packageW for "${k}"`); return span(`m:${k}:packageW`, f1(meanOf(w))); };
/** Prose: a fact. A pair prints "2 to 3", or with one decimal where it has one. */
function fact(k) {
  const v = F(k);
  const s = Array.isArray(v) ? (v[0] === v[1] ? `${v[0]}` : v.some((x) => !Number.isInteger(x)) ? `${f1(v[0])} to ${f1(v[1])}` : `${v[0]} to ${v[1]}`) : `${v}`;
  return span(`fact:${k}`, s);
}
const aboutFact = (k) => span(`fact:${k}`, `about ${whole(Array.isArray(F(k)) ? F(k) : [F(k), F(k)])}`);
/** A count from the numbers file's meta (runs). */
const metaNum = (k) => span(`meta:${k}`, `${N.meta[k]}`);
/** A whole number in words, from the data: "four". */
const NUMW = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];
const nWord = (ref, n) => span(ref, NUMW[n] ?? `${n}`);
/** The lowest and the highest of some values: "11.4 to 12.4". */
const rangeOf = (ref, vals) => span(ref, rng(lohi(vals), ' to '));
/** The series' day, "10 December 2026", from the numbers file. */
const DATE = (() => {
  const [y, m, d] = String(N.meta.date).split('-').map(Number);
  const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1];
  if (!y || !month || !d) throw new Error(`the numbers file's date is not one day: "${N.meta.date}" (the page says "in one sitting")`);
  return `${d} ${month} ${y}`;
})();
const Cap = (t) => t.replace(/^((?:<[^>]+>)*)([a-z])/, (_, tags, ch) => tags + ch.toUpperCase());

// ---------------------------------------------------------------- the rule of claims
/**
 * How a sits against b, by the runs (review r9 F4). gap = [lowest, highest] of a's run values minus b's; diff = the
 * difference of the means. "behind" only where every run of a is later than every run of b and the means differ by
 * at least a millisecond and by more than either side's own run-to-run spread (tt++'s is about 1 ms: its tick);
 * "ahead" the same the other way; otherwise "level": no difference we could measure.
 * which: 'median' (the typical reply) or 'slowTenth'.
 */
const MIN_GAP = 1;
function verdict(a, b, which = 'median') {
  const A = which === 'median' ? M(a).medians : M(a).slowTenths, B = which === 'median' ? M(b).medians : M(b).slowTenths;
  const gap = [Math.min(...A) - Math.max(...B), Math.max(...A) - Math.min(...B)];
  const diff = meanOf(A) - meanOf(B);
  const need = Math.max(MIN_GAP, Math.max(...A) - Math.min(...A), Math.max(...B) - Math.min(...B));
  const v = gap[0] > 0 && diff >= need ? 'behind' : gap[1] < 0 && -diff >= need ? 'ahead' : 'level';
  return { v, gap, diff };
}
const gapWords = (d) => `${half(Math.abs(d))}`;
/**
 * One clause, "Firefox is about 3 ms behind tt++" / "ahead of" / "between A and B there is no difference we could
 * measure". words 'client' (behind, ahead of) or 'state' (later than, sooner than).
 */
function versus(aName, a, bName, b, { words = 'client', which = 'median' } = {}) {
  const { v, diff } = verdict(a, b, which);
  const [behind, ahead] = words === 'client' ? ['behind', 'ahead of'] : ['later than', 'sooner than'];
  if (which === 'slowTenth') {
    const s = v === 'level' ? `in the slowest tenth there is no difference we could measure between ${aName} and ${bName}` : `in the slowest tenth ${aName} is about ${gapWords(diff)} ms ${v === 'behind' ? 'later than' : 'sooner than'} ${bName}`;
    return `<span data-ref="cmp:${a}|${b}:${which}" data-verdict="${v}">${s}</span>`;
  }
  const s = v === 'behind' ? `${aName} is about ${gapWords(diff)} ms ${behind} ${bName}`
    : v === 'ahead' ? `${aName} is about ${gapWords(diff)} ms ${ahead} ${bName}`
      : `between ${aName} and ${bName} there is no difference we could measure`;
  return `<span data-ref="cmp:${a}|${b}:${which}" data-verdict="${v}">${s}</span>`;
}
/** Only the size of a gap, "3.5", where a is behind b; the build fails if it is not. */
function behindBy(a, b, which = 'median') {
  const { v, diff } = verdict(a, b, which);
  if (v !== 'behind' || half(diff) < 1) problems.push(`the prose says ${a} is behind ${b} (${which}), but the data say "${v}" (${f1(diff)} ms)`);
  return `<span data-ref="cmp:${a}|${b}:${which}" data-verdict="${v}">${gapWords(diff)}</span>`;
}
/** A sentence that states a direction in its own words: the build fails when the verdict is not one of the kinds named. */
function assume(what, a, b, kinds, which = 'median') {
  const { v } = verdict(a, b, which);
  if (!kinds.includes(v)) problems.push(`the prose says "${what}", but ${a} against ${b} (${which}) is "${v}": rewrite the sentence`);
  return v;
}
const AL = ['ahead', 'level'];

// ---------------------------------------------------------------- names
const PRODUCT = FACTS.meta.product;
const INSTANT = 'instant paint';
// The owner's terminal client carries the same name (its README: "MUME Cockpit"). The chart's row has the label the
// owner chose (stage 98 goal 5) and a footnote; the prose calls it this.
const TERM = `${PRODUCT} for the terminal`;
// The version the page speaks of (the subtitle and the method): facts-102.json, meta.asOf. The measured build's
// commit is the numbers file's own.
const AS_OF = FACTS.meta.asOf;

// ---------------------------------------------------------------- drawing
// The page's own dark look. The three hues are slots 3, 1 and 2 of the dataviz reference palette's dark column
// (validated on this surface in stage 93: worst pair CVD dE 12.8). Every row carries its name and its figures, so
// no reading rests on colour; the two bars of a row differ by fill (solid, pale with an outline), not by hue.
// MUME Cockpit for the terminal (stage 98) takes tt++'s hue, its engine: a fourth hue fails the palette's all-pairs
// floors on this surface (violet, magenta and green each below CVD dE 4 against one of the three), and its name and
// figures carry its identity.
const C = {
  panel: '#1a1613', text: '#eadcc3', dim: '#a99a83', gold: '#e9c47c', grid: 'rgba(255,200,130,0.13)', band: 'rgba(231,102,36,0.10)',
  tt: '#00a888', mudlet: '#338ced', cockpit: '#e76624',
};
const CW = 0.602; // advance of DejaVu Sans Mono, in em
const r1 = (v) => Math.round(v * 10) / 10;
const escX = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wrap = (s, n) => {
  const out = [''];
  for (const w of s.split(' ')) {
    const last = out[out.length - 1];
    if (last && [...last].length + 1 + [...w].length > n) out.push(w);
    else out[out.length - 1] = last ? `${last} ${w}` : w;
  }
  return out;
};

/** An SVG under construction. It keeps the box of every text, so the build can report overflow and collisions without a browser. */
class Svg {
  constructor() { this.s = ''; this.boxes = []; }
  add(raw) { this.s += raw; }
  text(x, y, str, { size = 13, anchor = 'start', fill = C.text, bold = false } = {}) {
    const w = [...str].length * CW * size;
    const left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    this.boxes.push({ str, anchor, x0: left, x1: left + w, y0: y - size * 0.8, y1: y + size * 0.25 });
    this.s += `<text x="${r1(x)}" y="${r1(y)}" fill="${fill}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`} font-size="${size}"${bold ? ' font-weight="700"' : ''}>${escX(str)}</text>`;
    return w;
  }
  /** slack: how much wider the text may come out than its ideal advance (on a phone glyphs snap to whole pixels). */
  check(name, W, H, slack = 1) {
    for (const b of this.boxes) { const d = (b.x1 - b.x0) * (slack - 1); if (b.anchor !== 'start') b.x0 -= b.anchor === 'end' ? d : d / 2; if (b.anchor !== 'end') b.x1 += b.anchor === 'start' ? d : d / 2; }
    for (const b of this.boxes) if (b.x0 < 0 || b.x1 > W || b.y1 > H) problems.push(`${name}: text outside the picture: "${b.str}" (${Math.round(b.x0)}..${Math.round(b.x1)} of ${W})`);
    for (let i = 0; i < this.boxes.length; i++) for (let j = i + 1; j < this.boxes.length; j++) {
      const a = this.boxes[i], b = this.boxes[j];
      if (a.x0 < b.x1 + 8 && b.x0 < a.x1 + 8 && a.y0 < b.y1 && b.y0 < a.y1) problems.push(`${name}: texts collide: "${a.str}" and "${b.str}"`);
    }
  }
}
const niceMax = (v) => (v <= 18 ? 20 : v <= 27 ? 30 : v <= 37 ? 40 : v <= 46 ? 50 : Math.ceil(v / 20) * 20);
const ticksFor = (max) => { const step = max <= 20 ? 5 : 10; const t = []; for (let v = 0; v <= max; v += step) t.push(v); return t; };

// ---------------------------------------------------------------- the main chart's rows
// The owner's chart (stage 97 goal 5): the terminal clients through MMapper and MUME Cockpit in three browsers, the
// weather off and on. "Firefox, instant paint" is Firefox with layout.frame_rate 0 (footnote 1). A "weather on" row
// is, for each bar, the sky with the slowest tenth of the series' three living skies (footnote 2). MUME Cockpit for
// the terminal and powwow have two runs a bar (footnotes 3 and 4); tt++, Mudlet and powwow are bare, and the caption
// says that with a load they read the same (checked below). All of one series, M69, but MMapper's own client
// (footnote 5): a short series of its own the same evening, M70, under the condition checked above (TIE_MS).
const ROWS = [
  { id: 'tt.mm', name: 'tt++ through MMapper', color: C.tt },
  { id: 'mud.mm', name: 'Mudlet through MMapper', color: C.mudlet },
  // tt++'s hue for its two kin: a fourth hue fails the palette's floors; their names carry them.
  { id: 'ck.mm', name: 'MUME Cockpit for the terminal (tt++ + Lua + tmux)³', color: C.tt },
  { id: 'pw.mm', name: 'powwow through MMapper⁴', color: C.tt },
  // Mudlet's hue: the two clients with a window of their own (Qt programs, not a terminal in kitty), where tt++'s hue
  // stands for the terminal clients in kitty; a fourth hue fails the palette's floors, and its name carries it.
  { id: 'mmc.mm', name: "MMapper's own client⁵", color: C.mudlet, series: 'M70' },
  { id: 'ffi.off', name: 'Firefox, instant paint¹ · weather off', cockpit: true },
  { id: 'ffi.on', name: 'Firefox, instant paint¹ · weather on²', cockpit: true },
  { id: 'ff.off', name: 'Firefox as installed · weather off', cockpit: true },
  { id: 'ff.on', name: 'Firefox as installed · weather on²', cockpit: true },
  { id: 'cr.off', name: 'Chromium · weather off', cockpit: true },
  { id: 'cr.on', name: 'Chromium · weather on²', cockpit: true },
];
/** A weather-on bar names its sky beside its figures. */
const SKY_SHORT = { day: 'day', night: 'night', cloudy: 'cloudy' };
/** The rows of a profile, fastest first: by the mean of the two typical times. */
const rowsFor = (p) => ROWS.map((r) => ({ ...r, color: r.color ?? C.cockpit, u: `${p}.${r.id}.u`, c: `${p}.${r.id}.c` }))
  .map((r) => ({ ...r, order: (M(r.u).median + M(r.c).median) / 2 }))
  .sort((a, b) => a.order - b.order);
const AXIS = niceMax(Math.max(...['perf', 'bal'].flatMap((p) => ROWS.flatMap((r) => [M(`${p}.${r.id}.u`).slowTenth, M(`${p}.${r.id}.c`).slowTenth]))));
const SC = ['u', 'c'];

// The numbers file's own reduction of the chart must agree with ours, row by row (its weather-on rows pick the sky
// by the median, ours by the slow tenth: those are compared through the cells instead, in loadNumbers).
const FILE_ROW = {
  'tt++ through MMapper': 'tt.mm', 'Mudlet through MMapper': 'mud.mm', 'Firefox, instant paint, weather off': 'ffi.off', 'Firefox, instant paint, weather on': 'ffi.on',
  'Firefox, weather off': 'ff.off', 'Firefox, weather on': 'ff.on', 'Chromium, weather off': 'cr.off', 'Chromium, weather on': 'cr.on', 'tt++ direct (reference)': 'tt.direct',
  'MUME Cockpit (tt++ + Lua + tmux) through MMapper': 'ck.mm', 'powwow through MMapper': 'pw.mm', 'powwow through MMapper, loaded': 'pwl.mm',
  "tt++ through MMapper, GMCP on (the loaded rows' reference)": 'tt.gmcp', 'tt++ through MMapper, loaded': 'ttl.mm', 'Mudlet through MMapper, loaded': 'mudl.mm',
};
if (N.fileChart) for (const [p, profile] of Object.entries(PROFILE)) for (const fr of N.fileChart[profile] ?? []) {
  const id = FILE_ROW[fr.label];
  if (!id) { problems.push(`the numbers file's chart has a row we do not know: "${fr.label}"`); continue; }
  for (const sc of SC) {
    if (!fr[sc] || fr[sc].sky) continue;
    const m = M(`${p}.${id}.${sc}`);
    if (Math.abs(m.median - fr[sc].median) > 0.01 || Math.abs(m.slowTenth - fr[sc].slowTenth) > 0.01) problems.push(`${p}.${id}.${sc}: the numbers file's chart says ${fr[sc].median} / ${fr[sc].slowTenth}, our reduction ${f1(m.median)} / ${f1(m.slowTenth)}`);
  }
}

// The reducer's verdicts (r9: the means differ by 1 ms or more and by more than either side's run spread) against
// ours (verdict(): that, and every run of the one beyond every run of the other). Ours can only be the stricter: a
// pair the reducer calls level and we do not stops the build; a pair we call level and the reducer does not is said.
const REDUCED = {
  'tt++ loaded vs tt++': ['ttl.mm', 'tt.gmcp'], 'mudlet loaded vs mudlet': ['mudl.mm', 'mud.mm'], 'cockpit vs tt++': ['ck.mm', 'tt.gmcp'],
  'powwow loaded vs powwow': ['pwl.mm', 'pw.mm'], 'powwow vs tt++': ['pw.mm', 'tt.gmcp'], 'powwow loaded vs tt++': ['pwl.mm', 'tt.gmcp'], 'tt++ with GMCP vs tt++ without': ['tt.gmcp', 'tt.mm'],
};
const stricter = [];
for (const [p, profile] of Object.entries(PROFILE)) for (const [k, v] of Object.entries(N.verdicts[profile] ?? {})) {
  const [, name, sc] = /^(.*) ([uc])$/.exec(k) ?? [];
  const pair = REDUCED[name];
  if (!pair) { problems.push(`the numbers file has a verdict we do not know: "${profile} ${k}"`); continue; }
  for (const which of ['median', 'slowTenth']) {
    const ours = verdict(`${p}.${pair[0]}.${sc}`, `${p}.${pair[1]}.${sc}`, which).v !== 'level';
    if (ours && !v[which]) problems.push(`"${profile} ${k}" (${which}): the reducer says level, this build says they differ`);
    if (!ours && v[which]) stricter.push(`${profile} ${k} (${which})`);
  }
}
for (const name of Object.keys(REDUCED)) for (const sc of SC) for (const profile of Object.values(PROFILE)) if (!N.verdicts[profile]?.[`${name} ${sc}`]) problems.push(`the numbers file has no verdict "${profile} ${name} ${sc}"`);

// The chart's tt++, Mudlet and powwow rows are bare: that is only honest while each reads the same with a load, in
// both kinds of reply, the typical reply and the slowest tenth, on both profiles. And tt++ taking GMCP (the
// reference of the loaded rows and of MUME Cockpit for the terminal) must read as the chart's tt++, which takes none.
for (const p of Object.keys(PROFILE)) for (const sc of SC) for (const which of ['median', 'slowTenth']) {
  for (const [a, b, what] of [['ttl.mm', 'tt.gmcp', 'tt++'], ['mudl.mm', 'mud.mm', 'Mudlet'], ['pwl.mm', 'pw.mm', 'powwow']]) if (verdict(`${p}.${a}.${sc}`, `${p}.${b}.${sc}`, which).v !== 'level') problems.push(`the page says ${what} with a load reads the same as bare: ${p} ${sc} (${which}) no longer does; chart the loaded row`);
  if (verdict(`${p}.tt.gmcp.${sc}`, `${p}.tt.mm.${sc}`, which).v !== 'level') problems.push(`the page says tt++ taking GMCP reads the same as without: ${p} ${sc} (${which}) no longer does`);
}
/** The runs of a profile behind each bar of the chart's rows: the browsers, tt++ and Mudlet one number, the two-run rows another. */
const runsOf = (ids) => { const n = new Set(ids.flatMap((id) => ['perf', 'bal'].flatMap((p) => SC.map((sc) => M(`${p}.${id}.${sc}`).runs)))); if (n.size !== 1) problems.push(`rows ${ids.join(', ')} have different numbers of runs: the page says one number`); return [...n][0]; };
// M70's row is counted apart (another series, its own footnote), never folded into M69's count.
const RUNS_MAIN = runsOf(ROWS.filter((r) => !r.series).map((r) => r.id).filter((id) => !['ck.mm', 'pw.mm'].includes(id)));
const RUNS_70 = runsOf(ROWS.filter((r) => r.series === 'M70').map((r) => r.id));
{ const ids70 = ROWS.filter((r) => r.series === 'M70').map((r) => r.id.split('.')[0]); if (ids70.some((w) => !FROM70.has(w)) || [...FROM70].some((w) => !ids70.includes(w))) problems.push('the rows marked M70 and the keys read from M70 differ'); }
const RUNS_FEW = runsOf(['ck.mm', 'pw.mm', 'pwl.mm', 'ttl.mm', 'mudl.mm', 'tt.gmcp']);
// Replies a run: one number with the weather off, for the terminals and the movers, another under a sky.
for (const [k, want] of [...['ffi', 'ff', 'cr'].flatMap((w) => [[`${w}.off`, 'sends'], ...SKIES.map((s) => [`${w}.${s}`, 'sendsSky'])]), ...['tt.mm', 'tt.direct', 'tt.gmcp', 'ttl.mm', 'mud.mm', 'mudl.mm', 'ck.mm', 'pw.mm', 'pwl.mm', 'mmc.mm'].map((id) => [id, 'sends'])])
  for (const p of ['perf', 'bal']) for (const sc of SC) { const s = M(`${p}.${k}.${sc}`).sent; if (s.length !== 1 || s[0] !== F(want)) problems.push(`${p}.${k}.${sc}: ${s} replies a run, the page says ${F(want)}`); }
for (const [k, want] of [...['ffi', 'ff', 'cr'].flatMap((w) => [[`${w}.timers`, 'sends'], [`${w}.stats`, 'sends']]), ...['ff', 'ffu'].flatMap((w) => [[`${w}.tipday`, 'sendsSky'], [`${w}.tipnight`, 'sendsSky']])]) { const s = M(`bal.${k}.u`).sent; if (s.length !== 1 || s[0] !== F(want)) problems.push(`bal.${k}.u: ${s} replies a run, the page says ${F(want)}`); }

/**
 * The chart: per row a band (MUME Cockpit's rows tinted), its name, and two bars from zero to the typical reply
 * (upper: text on its own, solid; lower: the reply to your own command, pale) with a thin line on to the slowest
 * tenth, ended by a tick. The figures "typical / slowest tenth" at the right of each bar.
 */
function drawBars(g, { x, y, w, rows, max }) {
  const PITCH = 54, valueW = 158;
  const x0 = x + 6, x1 = x + w - valueW, X = (v) => x0 + (Math.min(v, max) / max) * (x1 - x0);
  const top = y, bottom = top + rows.length * PITCH;
  for (const v of ticksFor(max)) {
    g.add(`<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`);
    g.text(X(v), bottom + 15, v === max ? `${v} ms` : `${v}`, { size: 12, fill: C.dim, anchor: v === 0 ? 'start' : 'middle' });
  }
  rows.forEach((row, i) => {
    const ry = top + i * PITCH;
    if (row.cockpit) g.add(`<rect x="${x}" y="${ry + 1}" width="${w}" height="${PITCH - 3}" rx="3" fill="${C.band}"/><rect x="${x}" y="${ry + 1}" width="3" height="${PITCH - 3}" rx="1.5" fill="${C.cockpit}"/>`);
    g.text(x0 + (row.cockpit ? 4 : 0), ry + 16, row.name, { size: 13, bold: row.cockpit });
    [['u', ry + 22], ['c', ry + 36]].forEach(([sc, by]) => {
      const m = M(row[sc]);
      const a = X(m.median), b = X(m.slowTenth), h = 10, cy = by + h / 2;
      let s = sc === 'u'
        ? `<rect x="${x0}" y="${by}" width="${r1(a - x0)}" height="${h}" rx="2" fill="${row.color}"/>`
        : `<rect x="${x0 + 0.75}" y="${by + 0.75}" width="${r1(Math.max(a - x0 - 1.5, 0))}" height="${h - 1.5}" rx="2" fill="${row.color}" fill-opacity="0.28" stroke="${row.color}" stroke-width="1.5"/>`;
      if (b > a + 1) s += `<path d="M${r1(a)} ${cy}H${r1(b)}M${r1(b)} ${cy - 4}V${cy + 4}" stroke="${row.color}" stroke-width="1.5"/>`;
      g.add(s);
      g.text(x + w - 2, by + 9.5, `${m.sky ? `${SKY_SHORT[m.sky]}  ` : ''}${f1(m.median)} / ${f1(m.slowTenth)}`, { size: 12, anchor: 'end', fill: sc === 'u' ? C.text : C.dim });
    });
  });
  return bottom + 28;
}

/** The key: the two bars, the line, the figures. */
function legend(g, x, y, width) {
  const items = [
    { mark: 'u', label: 'text the game sends by itself' },
    { mark: 'c', label: 'the reply to your own command' },
    { mark: 'line', label: 'slowest tenth: 1 reply in 10 took longer' },
    { mark: 'none', label: 'typical / slowest tenth, ms; shorter is better' },
  ];
  let cy = y;
  for (const it of items) {
    const my = cy + 8;
    if (it.mark === 'u') g.add(`<rect x="${x}" y="${my - 5}" width="22" height="10" rx="2" fill="${C.dim}"/>`);
    else if (it.mark === 'c') g.add(`<rect x="${x + 0.75}" y="${my - 4.25}" width="20.5" height="8.5" rx="2" fill="${C.dim}" fill-opacity="0.28" stroke="${C.dim}" stroke-width="1.5"/>`);
    else if (it.mark === 'line') g.add(`<path d="M${x} ${my}H${x + 20}M${x + 20} ${my - 4}V${my + 4}" stroke="${C.dim}" stroke-width="1.5"/>`);
    const lines = wrap(it.label, Math.floor((width - 30) / (CW * 12.5 * 1.09)));
    lines.forEach((l, i) => g.text(x + 30, cy + 12 + i * 16, l, { size: 12.5, fill: C.dim }));
    cy += 16 * lines.length + 4;
  }
  return cy + 10;
}


/** The chart's footnotes, as the page and the pictures print them (owner, stage 97 goal 5). */
function chartNotes(p) {
  const balBest = [M('bal.ffi.off.u').median, M('bal.ffi.off.c').median], balTt = [M('bal.tt.mm.u').median, M('bal.tt.mm.c').median];
  const notes = [
    `¹ Instant paint: layout.frame_rate = 0 in Firefox's about:config. Firefox then shows a new picture as soon as it is ready instead of waiting for the screen's next refresh.`,
    `² Weather on: the weather effects as they are when you first open ${PRODUCT}, under three skies left to move as they do in play (a day, a night, a cloudy day). The bar is the sky with the slowest tenth for that row and bar, named beside its figures. No rain, snow or fog.`,
    `³ ${TERM} ${F('ver.cockpit')}: the client the browser version is modelled on, with its triggers, panes and log, through MMapper, in kitty with its panes idle; the time from your key to the command leaving it is not included. ${Cap(NUMW[RUNS_FEW])} runs a bar.`,
    `⁴ powwow ${F('ver.powwow')} through MMapper: a terminal client like tt++, in kitty, with no definition file and without GMCP (powwow turns it down). ${Cap(NUMW[RUNS_FEW])} runs a bar.`,
    `⁵ MMapper's own client: the client panel built into MMapper ${F('ver.mmapper')}, in its own window with the map beside the text. Measured in a short series of its own later the same day, ${NUMW[RUNS_70]} runs a bar, in which tt++ through MMapper read the same as in the main series.`,
  ];
  if (p === 'perf') notes.push(`Power: every client ran on the laptop's performance power profile. On its default balanced profile: ${PRODUCT} in the browser at its best ${whole(lohi(balBest), '–')} ms, tt++ through MMapper ${whole(lohi(balTt), '–')} ms.`);
  else notes.push(`Power: every client ran on the laptop's default balanced power profile.`);
  // The page's CSS numbers the first five notes (figure .fn li:nth-child(n+6) gets a bullet): keep the two in step.
  if (!notes.slice(0, 5).every((n, i) => n.startsWith('¹²³⁴⁵'[i])) || notes.slice(5).some((n) => /^[¹²³⁴⁵⁶⁷⁸⁹]/.test(n))) problems.push('chart notes: the numbered notes are not ¹ to ⁵: change the nth-child of figure .fn');
  notes.push(`Method: one Linux laptop (Wayland, ${F('hz')} Hz), ${DATE}; from the game's text reaching the computer to the client handing its picture with the text to the system; ${RUNS_MAIN} runs a bar (${RUNS_FEW} for rows ³ and ⁴, ${RUNS_70} for row ⁵) of ${F('sends')} replies, ${F('sendsSky')} under a sky; on mains. Fastest first; ${PRODUCT}'s browser rows highlighted.`);
  return notes;
}
// The terminal clients beside the browser one, in the title and the lead; MMapper's own client (stage 103, M70) is
// named apart where a sentence says what the charts show, since it does not go "through MMapper".
const OTHERS = 'tt++, Mudlet and powwow';
const MMC = "MMapper's own client";
const MAIN_TITLE = `${PRODUCT}, tt++, Mudlet, powwow and ${MMC}: from the game's text to the picture`;
const CHARTS = [
  { id: 1, p: 'perf', file: 'chart-1-main', title: MAIN_TITLE, sub: 'Performance power profile' },
  { id: 2, p: 'bal', file: 'chart-2-balanced', title: `The same on the laptop's default balanced power profile`, sub: 'Balanced power profile' },
];

/**
 * A chart as SVG. kind: 'page' (one column, 440 units, in a figure whose title and notes are HTML),
 * 'share' (standalone with title, notes, source and background, 760 units, shown at 1140 px). About has no chart
 * since stage 99 (the owner: a few sentences; the chart lives in the report).
 */
function drawChart(def, kind) {
  const g = new Svg();
  const W = kind === 'share' ? 760 : 440, pad = kind === 'page' ? 2 : 16;
  let y = pad;
  if (kind === 'share') {
    for (const line of wrap(def.title, Math.floor((W - pad * 2) / (CW * 20)))) { g.text(pad, y + 20, line, { size: 20, bold: true, fill: '#fff1d8' }); y += 28; }
    g.text(pad, y + 13, `${def.sub}. ${DRAFT ? 'DRAFT NUMBERS.' : ''}`.trim(), { size: 13, fill: DRAFT ? C.gold : C.dim }); y += 26;
  } else if (DRAFT) { g.text(pad, y + 13, 'DRAFT NUMBERS', { size: 13, bold: true, fill: C.gold }); y += 22; }
  y = legend(g, pad, y, W - pad * 2);
  y = drawBars(g, { x: pad, y, w: W - pad * 2, rows: rowsFor(def.p), max: AXIS });
  if (kind !== 'page') {
    const chars = Math.floor((W - pad * 2) / (CW * 12 * (kind === 'share' ? 1 : 1.09)));
    for (const n of chartNotes(def.p)) { for (const line of wrap(n, chars)) { g.text(pad, y + 10, line, { size: 12, fill: C.dim }); y += 16; } y += 3; }
    if (kind === 'share') { y += 6; for (const line of wrap(FACTS.meta.source, chars)) { g.text(pad, y + 10, line, { size: 12, fill: C.dim }); y += 16; } }
  }
  const H = Math.ceil(y + pad);
  g.check(`chart ${def.id} (${kind})`, W, H, kind === 'share' ? 1 : 1.09);
  return { body: g.s, W, H };
}

/** What a chart shows, in words, for readers who cannot see it. */
function describe(def) {
  const rows = rowsFor(def.p).map((r) => {
    const u = M(r.u), c = M(r.c);
    const sky = (m) => (m.sky ? ` (${SKY_NAME[m.sky]})` : '');
    return `${r.name.replace(/[¹²³⁴⁵]/g, '')}: text on its own ${f1(u.median)} ms typical, ${f1(u.slowTenth)} slowest tenth${sky(u)}; your command ${f1(c.median)}, ${f1(c.slowTenth)}${sky(c)}`;
  });
  return `${def.sub}, fastest first. ${rows.join('. ')}.`;
}

const HALO = `text{paint-order:stroke;stroke:${C.panel};stroke-width:4px;stroke-linejoin:round}`;
const FONT = `font-family="'DejaVu Sans Mono', ui-monospace, Menlo, Consolas, monospace"`;
function pageSvg(def) {
  const { body, W, H } = drawChart(def, 'page');
  return `<svg data-ref="chart:${def.id}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="c${def.id}-t c${def.id}-d"><title id="c${def.id}-t">${escX(def.title)}</title><desc id="c${def.id}-d">${escX(describe(def))}</desc>${body}</svg>`;
}
function standaloneSvg(def, kind, scale) {
  const { body, W, H } = drawChart(def, kind);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Built by notes/research/latency/page/build-latency-page.mjs: do not edit.${DRAFT ? ' DRAFT: stub numbers.' : ''} -->
<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * scale)}" height="${Math.round(H * scale)}" viewBox="0 0 ${W} ${H}" ${FONT}>
<title>${escX(def.title)}</title><desc>${escX(describe(def))}</desc>
<style>${HALO}</style>
<rect width="${W}" height="${H}" fill="${C.panel}"/>
${body}
</svg>
`;
}
const figure = (def, says) => `<figure id="chart-${def.id}">
<h3>${escX(def.title)}</h3>
<p class="what">${escX(def.sub)}. Milliseconds from the game&#8217;s text reaching the computer to the client handing over its picture with the text; shorter is better. The network is left out.</p>
${pageSvg(def)}
<ol class="fn">${chartNotes(def.p).map((n) => `<li data-ref="chart:${def.id}:note">${escX(n.replace(/^[¹²³⁴⁵] /, ''))}</li>`).join('')}</ol>
${says ? `<figcaption><b>What this says:</b> ${says}</figcaption>` : ''}
<p class="dl">This chart as a picture to share: <a href="latency/${def.file}.png">PNG</a></p>
</figure>`;

// ---------------------------------------------------------------- tables
const cell2 = (k) => { const m = M(k); return `${span(`m:${k}:median`, rng(lohi(m.medians)))}</td><td>${span(`m:${k}:slowTenth`, rng(lohi(m.slowTenths)))}</td><td>${m.packageW.length ? span(`m:${k}:packageW`, rng(lohi(m.packageW))) : '&#8211;'}`; };
const PAGES = [['ffi', `Firefox, ${INSTANT}`], ['ff', 'Firefox as installed'], ['cr', 'Chromium']];
const TERMS = [['tt.mm', 'tt++ through MMapper'], ['mud.mm', 'Mudlet through MMapper'], ['tt.direct', 'tt++ connected directly'], ['tt.gmcp', 'tt++ through MMapper, taking GMCP'],
  ['ttl.mm', 'tt++ through MMapper with a load'], ['mudl.mm', 'Mudlet through MMapper with a load'], ['ck.mm', `${TERM} (tt++ + Lua + tmux) through MMapper`],
  ['pw.mm', 'powwow through MMapper'], ['pwl.mm', 'powwow through MMapper with a load'], ['mmc.mm', 'MMapper&#8217;s own client (a series of its own)']];
/** A row's name, with its runs where they are not the chart's usual number: "(two runs)". */
const rowName = (n, k) => (M(k).runs === RUNS_MAIN ? n : `${n} (${nWord(`m:${k}:runs`, M(k).runs)} runs)`);
function fullTable(p) {
  const rows = [
    ...TERMS.map(([id, n]) => [n, id]),
    ...PAGES.flatMap(([w, n]) => ['off', ...SKIES].map((s) => [`${n}: ${SKY_NAME[s]}`, `${w}.${s}`])),
  ];
  return `<div class="scroll" tabindex="0" role="region" aria-label="Table: every measurement, ${PROFILE[p]} profile">
<table>
<caption>Every measurement on the ${PROFILE[p]} power profile</caption>
<thead><tr><th scope="col" rowspan="2">Milliseconds; watts</th><th scope="colgroup" colspan="3">Text on its own</th><th scope="colgroup" colspan="3">Your command</th></tr>
<tr><th scope="col">Typical</th><th scope="col">Slowest tenth</th><th scope="col">W</th><th scope="col">Typical</th><th scope="col">Slowest tenth</th><th scope="col">W</th></tr></thead>
<tbody>
${rows.map(([n, id]) => `<tr><th scope="row">${rowName(n, `${p}.${id}.u`)}</th><td>${cell2(`${p}.${id}.u`)}</td><td>${cell2(`${p}.${id}.c`)}</td></tr>`).join('\n')}
</tbody>
</table>
</div>`;
}
/** Things that move and the second Firefox setting: text on its own, balanced. */
function moversTable() {
  const rows = [
    ...PAGES.map(([w, n]) => [`${n}: a spell timer pulsing, a group-mate&#8217;s bars sliding`, `bal.${w}.timers.u`]),
    ...PAGES.map(([w, n]) => [`${n}: a kill sliding into the Statistics pane`, `bal.${w}.stats.u`]),
    ['Firefox as installed: a day sky, the second setting&#8217;s runs', 'bal.ff.tipday.u'], ['Firefox as installed with the second setting: a day sky', 'bal.ffu.tipday.u'],
    ['Firefox as installed: a night sky, the second setting&#8217;s runs', 'bal.ff.tipnight.u'], ['Firefox as installed with the second setting: a night sky', 'bal.ffu.tipnight.u'],
  ];
  return `<div class="scroll" tabindex="0" role="region" aria-label="Table: text while things move, balanced profile">
<table>
<caption>Text on its own while things move, and the second Firefox setting, on the balanced power profile</caption>
<thead><tr><th scope="col">Milliseconds; watts</th><th scope="col">Typical</th><th scope="col">Slowest tenth</th><th scope="col">W</th></tr></thead>
<tbody>
${rows.map(([n, k]) => `<tr><th scope="row">${n}</th><td>${cell2(k)}</td></tr>`).join('\n')}
</tbody>
</table>
</div>`;
}

// ---------------------------------------------------------------- prose
// The short answer is built from the verdicts: what it says depends on where the figures fall.
// ---- against tt++: the typical reply and the slowest tenth, each by the rule.
const vT = (k, which = 'median') => verdict(k, `perf.tt.mm.${k.slice(-1)}`, which).v;
const vM = (k, which = 'median') => verdict(k, `perf.mud.mm.${k.slice(-1)}`, which).v;
const ttOK = SC.every((sc) => AL.includes(vT(`perf.ffi.off.${sc}`)));
const anyAhead = SC.some((sc) => vT(`perf.ffi.off.${sc}`) === 'ahead');
const steadier = SC.every((sc) => vT(`perf.ffi.off.${sc}`, 'slowTenth') === 'ahead');
// With the weather on (stage 102, M69: living skies), against tt++, every sky and both kinds of reply. The typical
// reply: "level, with the weather off and on" only where every one is level. The slowest tenth: level, or later for
// the skies and replies named, by up to the largest gap (never "steadier": a verdict ahead stops the build).
const wxOK = SKIES.every((s) => SC.every((sc) => AL.includes(vT(`perf.ffi.${s}.${sc}`))));
const wxLevel = SKIES.every((s) => SC.every((sc) => vT(`perf.ffi.${s}.${sc}`) === 'level'));
const wxTail = SKIES.flatMap((s) => SC.map((sc) => ({ s, sc, ...verdict(`perf.ffi.${s}.${sc}`, `perf.tt.mm.${sc}`, 'slowTenth') })));
const wxBehind = wxTail.filter((x) => x.v === 'behind');
if (wxTail.some((x) => x.v === 'ahead')) problems.push('with the weather on a slowest tenth of instant paint is ahead of tt++: the short answer says "level or later": rewrite');
const SCENE_SHORT = { u: 'text on its own', c: 'the reply to your command' };
const orList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a.at(-1)}`);
const wxTailWords = !wxBehind.length ? 'level with tt++&#8217;s'
  : `level with tt++&#8217;s or, for ${SC.filter((sc) => wxBehind.some((x) => x.sc === sc)).map((sc) => `${SCENE_SHORT[sc]} under ${orList(SKIES.filter((s) => wxBehind.some((x) => x.sc === sc && x.s === s)).map((s) => SKY_NAME[s]))}`).join(' and ')}, up to ${span('wxTail:max', `about ${gapWords(Math.max(...wxBehind.map((x) => x.diff)))}`)} ms later`;
const mudOK = SC.every((sc) => AL.includes(vM(`perf.ffi.off.${sc}`)));
// tt++'s own run-to-run spread (its 10 ms tick), the largest of its two scenes: why 6.1 against 6.6 is "level".
const ttSpread = Math.max(...SC.map((sc) => { const m = M(`perf.tt.mm.${sc}`).medians; return Math.max(...m) - Math.min(...m); }));
const ttSpreadS = span('spread:perf.tt.mm', `about ${Math.round(ttSpread) || 1}`);

// Mudlet. Everything the page says of Mudlet against MUME Cockpit is chosen here from the verdicts, so a changed
// reading changes these words and nothing else.
const perfRows = ROWS.map((r) => r.id);
const mudFastest = SC.every((sc) => perfRows.every((id) => id === 'mud.mm' || M(`perf.mud.mm.${sc}`).median < M(`perf.${id}.${sc}`).median));
const mudBalLevel = SC.every((sc) => verdict(`bal.mud.mm.${sc}`, `bal.tt.mm.${sc}`).v === 'level');
const MUD = {
  head: mudOK ? ' Mudlet too.' : ' Mudlet is faster.',
  line: mudOK ? '' : `<li><strong>Mudlet through MMapper</strong> is ${mudFastest ? 'the fastest client we measured' : 'faster'} on the performance profile: ${typ('perf.mud.mm.u')} ms typical and ${p90('perf.mud.mm.u')} in the slowest tenth for text the game sends by itself, ${typ('perf.mud.mm.c')} and ${p90('perf.mud.mm.c')} for the reply to your command. Against ${PRODUCT} at its best, ${versus('Mudlet', 'perf.mud.mm.u', PRODUCT, 'perf.ffi.off.u')} for text on its own and ${versus('Mudlet', 'perf.mud.mm.c', PRODUCT, 'perf.ffi.off.c').replace('Mudlet is ', '')} for your command. On the balanced profile Mudlet is ${typ('bal.mud.mm.u')} / ${p90('bal.mud.mm.u')} (typed ${typ('bal.mud.mm.c')})${mudBalLevel ? ', level with tt++' : ''}.</li>`,
};
if (!mudOK) for (const sc of SC) assume('Mudlet is faster than MUME Cockpit at its best', `perf.mud.mm.${sc}`, `perf.ffi.off.${sc}`, ['ahead']);
// powwow: the fastest row on both charts. Its words are chosen here, from the verdicts.
const pwFastest = SC.every((sc) => perfRows.every((id) => id === 'pw.mm' || M(`perf.pw.mm.${sc}`).median < M(`perf.${id}.${sc}`).median));
for (const sc of SC) for (const w of ['median', 'slowTenth']) {
  assume('powwow is faster than MUME Cockpit at its best', `perf.pw.mm.${sc}`, `perf.ffi.off.${sc}`, ['ahead'], w);
  assume('powwow is faster than tt++ (no tick)', `perf.pw.mm.${sc}`, `perf.tt.mm.${sc}`, ['ahead'], w);
}
const PWL = {
  head: pwFastest ? ' powwow is the fastest of all.' : ' powwow is faster.',
  line: `<li><strong>powwow through MMapper</strong> is ${pwFastest ? 'the fastest client we measured' : 'faster'}: ${typ('perf.pw.mm.u')} ms typical and ${p90('perf.pw.mm.u')} in the slowest tenth for text the game sends by itself, ${typ('perf.pw.mm.c')} and ${p90('perf.pw.mm.c')} for the reply to your command (on the balanced profile ${typ('bal.pw.mm.u')} / ${p90('bal.pw.mm.u')}). It has no tick: it draws a reply as soon as it reads it, where tt++ waits for its tick of a hundredth of a second. Against ${PRODUCT} at its best, ${versus('powwow', 'perf.pw.mm.u', PRODUCT, 'perf.ffi.off.u')} for text on its own. It took no GMCP, which it turns down. With a load like ${TERM}&#8217;s it read the same as bare.</li>`,
};

const sceneWords = { u: 'text the game sends by itself', c: 'the reply to your own command' };
/** One scene against tt++: the typical reply and the slowest tenth, each with its verdict. A weather-on key names its sky. */
const vsTtLine = (k, sc) => {
  const v = verdict(k, `perf.tt.mm.${sc}`).v;
  const med = v === 'level' ? `<span data-ref="cmp:${k}|perf.tt.mm.${sc}:median" data-verdict="level">no difference we could measure</span>` : versus(PRODUCT, k, 'tt++', `perf.tt.mm.${sc}`);
  return `for ${sceneWords[sc]}${M(k).sky ? ` (${SKY_NAME[M(k).sky]})` : ''}, ${typ(k)} ms typical against tt++&#8217;s ${typ(`perf.tt.mm.${sc}`)} (${med}), and ${p90(k)} against ${p90(`perf.tt.mm.${sc}`)} ms in the slowest tenth (${versus(PRODUCT, k, 'tt++', `perf.tt.mm.${sc}`, { which: 'slowTenth' }).replace(/in the slowest tenth /, '')})`;
};
const bestLine = (where) => SC.map((sc) => vsTtLine(`perf.ffi.${where}.${sc}`, sc)).join('; ');

/**
 * A change from one state to another in words, by the page's rule (review r12 F1): "about 3 ms later" only where
 * verdict() says behind, "no later" where it says ahead (never "sooner": r9 F6), otherwise "unchanged".
 */
const stateWord = (on, off, which = 'median') => {
  const { v, diff } = verdict(on, off, which);
  return v === 'behind' ? `about ${gapWords(diff)} ms later` : v === 'ahead' ? 'no later' : 'unchanged';
};
const stateWords = (on, off, which = 'median') => span(`delta:${on}|${off}:${which}`, stateWord(on, off, which));
/** How a sits beside b, as a word for a list of comparisons: "level", "about 2 ms later", "about 2 ms sooner". */
const relWord = (a, b, which = 'median') => { const { v, diff } = verdict(a, b, which); return `<span data-ref="cmp:${a}|${b}:${which}" data-verdict="${v}">${v === 'level' ? 'level' : `about ${gapWords(diff)} ms ${v === 'behind' ? 'later' : 'sooner'}`}</span>`; };
const wxLine = `<li><strong>With the weather on</strong> (for each kind of reply, the sky with the slowest tenth of the three we measured): ${bestLine('on')}.</li>`;

// Firefox as installed and instant paint show text on its own equally soon with the weather off (the caption).
const ffStillLevel = verdict('perf.ff.off.u', 'perf.ffi.off.u').v === 'level';
const says1 = `${ttOK ? `${PRODUCT} in Firefox with ${INSTANT} is level with tt++ through MMapper in the typical reply${wxOK && wxLevel ? ', with the weather off and on' : wxOK ? '' : ' with the weather off'}.${steadier ? ` Its slowest tenth is steadier than tt++&#8217;s with the weather off; with the weather on it is ${wxTailWords}.` : ''}` : `${PRODUCT} at its best is close to tt++ through MMapper, not level.`}${mudOK ? '' : ` Mudlet through MMapper is ${mudFastest ? 'the fastest of all' : 'faster'}.`} powwow through MMapper is ${pwFastest ? 'the fastest of all' : 'faster'}: it has no tick. Firefox as installed and Chromium are slower, most of all for the reply to your own command${ffStillLevel ? `; with the weather off, Firefox as installed shows text the game sends by itself as soon as ${INSTANT} does` : ''}. With a load like that of ${TERM} (${fact('load.triggers')} triggers, ${fact('load.aliases')} aliases, ${fact('load.highlights')} highlights, GMCP handlers and a log of every line), tt++, Mudlet and powwow read the same as bare.`;
if (anyAhead) problems.push('says1 says "level with tt++" but a verdict is "ahead": reword');
assume('chart 1: Firefox as installed is slower for the reply to your own command', 'perf.ff.off.c', 'perf.ffi.off.c', ['behind']);
assume('chart 1: Chromium is slower for the reply to your own command', 'perf.cr.off.c', 'perf.ffi.off.c', ['behind']);
assume('chart 1: Chromium is slower for text on its own', 'perf.cr.off.u', 'perf.ffi.off.u', ['behind']);
// "most of all for the reply to your own command": each is further behind instant paint there than for text on its own.
for (const w of ['ff', 'cr']) if (!(M(`perf.${w}.off.c`).median - M('perf.ffi.off.c').median > M(`perf.${w}.off.u`).median - M('perf.ffi.off.u').median)) problems.push(`chart 1: "${w} is slower, most of all for the reply to your own command": no longer so`);

// MUME Cockpit for the terminal: against bare tt++ taking the same GMCP (its reference in the series) and against
// Firefox with instant paint, the weather off. Every direction is the data's; on the balanced profile the four
// comparisons with Firefox are printed as they fall (level, later or sooner).
const ckVsFf = (sc) => `${relWord(`bal.ck.mm.${sc}`, `bal.ffi.off.${sc}`)} in the typical reply (${typ(`bal.ck.mm.${sc}`)} against ${typ(`bal.ffi.off.${sc}`)}) and ${relWord(`bal.ck.mm.${sc}`, `bal.ffi.off.${sc}`, 'slowTenth')} in the slowest tenth (${p90(`bal.ck.mm.${sc}`)} against ${p90(`bal.ffi.off.${sc}`)})`;
const ckLine = `<p><strong>Against ${TERM}.</strong> The client the browser version is modelled on adds Lua and tmux to tt++, with its triggers, panes and log. It shows the text ${typ('perf.ck.mm.u')} ms after the server sends it (${p90('perf.ck.mm.u')} in the slowest tenth): ${versus('it', 'perf.ck.mm.u', 'bare tt++', 'perf.tt.gmcp.u')}. ${PRODUCT} in Firefox with ${INSTANT} showed it about ${behindBy('perf.ck.mm.u', 'perf.ffi.off.u')} ms sooner in the typical reply and about ${behindBy('perf.ck.mm.u', 'perf.ffi.off.u', 'slowTenth')} ms sooner in the slowest tenth. On the balanced profile it is ${typ('bal.ck.mm.u')} / ${p90('bal.ck.mm.u')}, about ${behindBy('bal.ck.mm.u', 'bal.tt.gmcp.u')} ms after bare tt++. Beside Firefox with ${INSTANT} it is there, for text on its own, ${ckVsFf('u')}; for the reply to a typed command, ${ckVsFf('c')}. Measured in kitty with its panes idle, ${nWord('m:perf.ck.mm.u:runs', M('perf.ck.mm.u').runs)} runs on each profile; the time from your key to the command leaving it is not included (<a href="#limits">below</a>).</p>`;
for (const sc of SC) for (const w of ['median', 'slowTenth']) {
  assume(`${TERM} is behind bare tt++ (chart footnote, short answer)`, `perf.ck.mm.${sc}`, `perf.tt.gmcp.${sc}`, ['behind'], w);
  assume(`${TERM} is behind Firefox with instant paint on the performance profile`, `perf.ck.mm.${sc}`, `perf.ffi.off.${sc}`, ['behind'], w);
}

// What the performance profile gains, balanced minus performance, typical reply, ms.
const gainOf = (k) => M(`bal.${k}`).median - M(`perf.${k}`).median;
if (!(gainOf('ffi.off.u') > gainOf('tt.mm.u') && gainOf('ffi.off.u') > gainOf('mud.mm.u'))) problems.push('the prose says balanced costs the browser more than the desktop clients: no longer so');
// Balanced: how far each browser is behind both terminals, text on its own, weather off.
const balGap = (w) => { const ds = ['tt.mm', 'mud.mm'].map((t) => { assume(`balanced: ${w} behind ${t}`, `bal.${w}.off.u`, `bal.${t}.u`, ['behind']); return M(`bal.${w}.off.u`).median - M(`bal.${t}.u`).median; }); return span(`balGap:${w}`, whole(lohi(ds))); };
/** The typical replies of a browser under the three skies, lowest to highest: "11.4 to 12.4". */
const skyRange = (p, w, sc) => rangeOf(`skies:${p}.${w}.${sc}:median`, SKIES.map((s) => M(`${p}.${w}.${s}.${sc}`).median));

// ---------------------------------------------------------------- things that move (M69's movers part)
// Text on its own while a spell timer pulses and a group-mate's bars slide, and while a kill slides into the
// Statistics pane; balanced, the weather off, beside the still page of the same series (bal.<w>.off.u).
// A player's unit: screen pictures on the measured screen (60 Hz: a picture lasts about 17 ms).
const PIC_MS = 1000 / F('hz');
/** ms [low, high] in screen pictures, in words: "about one screen picture", "two to three screen pictures"; null under a quarter. */
function picWords([lo, hi]) {
  const w = (ms) => { const r = ms / PIC_MS; return r < 0.25 ? null : r < 0.42 ? 'a third' : r < 0.75 ? 'half' : NUMW[Math.min(6, Math.max(1, Math.round(r)))]; };
  const frac = (x) => x === 'a third' || x === 'half';
  const one = (x) => (frac(x) ? `about ${x} ${x === 'half' ? 'a' : 'of a'} screen picture` : `about ${x} screen picture${x === 'one' ? '' : 's'}`);
  const a = w(lo), b = w(hi);
  if (!b) return null;
  if (!a) return `up to ${one(b).replace(/^about /, '')}`;
  // A top under one whole picture that rounds to 'one' reads "nearly one"; one that is over a picture by a sixth or
  // more and still rounds to 'one' reads "more than one" (stage 102: 21.7 ms is not "about one").
  if (a === b) return a === 'one' && hi < PIC_MS ? 'nearly one screen picture' : a === 'one' && lo > PIC_MS * 7 / 6 ? 'more than one screen picture' : one(a);
  const bb = b === 'half' && hi / PIC_MS < 0.5 ? 'nearly half' : b === 'one' && hi < PIC_MS ? 'nearly one' : b;
  return frac(b) ? `${a} to ${bb} a screen picture` : `${a} to ${b} screen picture${b === 'one' ? '' : 's'}`;
}
/** How much later a moving state is than the still page, in screen pictures; only where it is later by the rule. */
const laterPics = (k, still) => {
  const { v, diff } = verdict(k, still);
  if (v !== 'behind') { problems.push(`the prose says ${k} is later than ${still}, the data say "${v}"`); return ''; }
  const s = picWords([diff, diff]);
  return s ? `${span(`pics:${k}|${still}`, s)} later` : stateWords(k, still);
};
const stillOf = (w) => `bal.${w}.off.u`;
const moveFig = (k) => `${typ(k)} ms (${p90(k)} in the slowest tenth)`;
// The sentences below state these directions in their own words.
assume('instant paint with timers and bars moving reads as its still page', 'bal.ffi.timers.u', stillOf('ffi'), ['level']);
assume('instant paint is no later while a kill slides', 'bal.ffi.stats.u', stillOf('ffi'), ['ahead', 'level']);
assume('Chromium\'s typical reply while a kill slides is its still page\'s', 'bal.cr.stats.u', stillOf('cr'), ['level']);
assume('Chromium\'s slowest tenth while a kill slides is later than its still page\'s', 'bal.cr.stats.u', stillOf('cr'), ['behind'], 'slowTenth');
const statsW = `${watts('bal.ffi.stats.u')} W against ${watts('bal.ff.stats.u')} W as installed`;
if (!(meanOf(M('bal.ffi.stats.u').packageW) - meanOf(M('bal.ff.stats.u').packageW) > 3)) problems.push('the prose says instant paint draws clearly more power while kills slide into the Statistics pane: no longer so');
const movingSection = `<h2 id="moving">Text while things move</h2>
<p>Some things on the page move by themselves: a pulsing spell timer, a group-mate&#8217;s bars sliding in a fight, a new kill sliding into the Statistics pane, the sky. A browser that keeps time with the screen can hold the text back while they move. We timed two such states beside the still page, for text the game sends by itself, on the balanced profile with the weather off (on a ${fact('hz')} Hz screen a picture lasts ${aboutFact('refresh')} ms). The sky is in <a href="#weather">the weather</a>.</p>
<p><strong>A spell timer pulsing and a group-mate&#8217;s bars sliding:</strong></p>
<ul>
<li><strong>Firefox with ${INSTANT}:</strong> ${moveFig('bal.ffi.timers.u')}, as on a still page (${typ(stillOf('ffi'))}).</li>
<li><strong>Firefox as installed:</strong> ${moveFig('bal.ff.timers.u')}, against ${typ(stillOf('ff'))} on a still page: ${laterPics('bal.ff.timers.u', stillOf('ff'))}.</li>
<li><strong>Chromium:</strong> ${moveFig('bal.cr.timers.u')}, against ${typ(stillOf('cr'))} on a still page: ${laterPics('bal.cr.timers.u', stillOf('cr'))}.</li>
</ul>
<p><strong>A kill sliding into the Statistics pane</strong> (the pane shown, and a kill before every reply, far more often than in play):</p>
<ul>
<li><strong>Firefox with ${INSTANT}:</strong> ${moveFig('bal.ffi.stats.u')}, no later than on a still page (${typ(stillOf('ffi'))}); but Firefox then draws without a pause, and the processor drew ${statsW}.</li>
<li><strong>Firefox as installed:</strong> ${moveFig('bal.ff.stats.u')}, against ${typ(stillOf('ff'))} on a still page: ${laterPics('bal.ff.stats.u', stillOf('ff'))}.</li>
<li><strong>Chromium:</strong> ${typ('bal.cr.stats.u')} ms typical, as on a still page (${typ(stillOf('cr'))}), but ${p90('bal.cr.stats.u')} against ${p90(stillOf('cr'))} in the slowest tenth (${stateWords('bal.cr.stats.u', stillOf('cr'), 'slowTenth')}).</li>
</ul>
<p><strong>Why.</strong> Chromium draws a moving thing apart from the page, a new picture on every screen refresh, and each picture waits until the screen has taken the one before. Text that arrives meanwhile waits behind them for a picture of its own. Firefox as installed, while anything moves, puts its pictures together on the screen&#8217;s refresh, so new text waits for the next one; on a still page it does that at once. With ${INSTANT} Firefox does not wait for the screen at all. In ${PRODUCT} the spell timer and the bars move in twenty steps a second in every browser, and in Chromium a kill&#8217;s slide does too: between two steps nothing moves, Chromium has no picture in flight, and the text goes out with the next one. Firefox as installed still waits for the screen while the steps come. This is our reading of how the browsers draw, not something their makers have confirmed.</p>
<p>The darkening at the edges of the screen while your character rested or slept, which earlier versions had, is gone.</p>
${moversTable()}`;

const notLine = [
  `<li><strong>Firefox as installed</strong> (no setting changed): with the weather off, for text the game sends by itself ${typ('perf.ff.off.u')} ms against tt++&#8217;s ${typ('perf.tt.mm.u')} (${versus(PRODUCT, 'perf.ff.off.u', 'tt++', 'perf.tt.mm.u')}); with the weather on that text takes ${skyRange('perf', 'ff', 'u')} ms under the three skies, and the reply to your own command is about ${behindBy('perf.ff.off.c', 'perf.tt.mm.c')} ms behind tt++ (${typ('perf.ff.off.c')} ms against ${typ('perf.tt.mm.c')}; with the weather on ${skyRange('perf', 'ff', 'c')}). By our reading Firefox waits for the screen&#8217;s next refresh after your key press and while the sky moves; ${INSTANT} takes that wait away.</li>`,
  `<li><strong>Chromium:</strong> for text the game sends by itself ${typ('perf.cr.off.u')} ms (${versus(PRODUCT, 'perf.cr.off.u', 'tt++', 'perf.tt.mm.u')}); the reply to your command is about ${behindBy('perf.cr.off.c', 'perf.tt.mm.c')} ms behind tt++ (${typ('perf.cr.off.c')} ms against ${typ('perf.tt.mm.c')}). While a spell timer pulses and a group-mate&#8217;s bars slide in a fight, Chromium holds the text back: ${typ('bal.cr.timers.u')} ms, against ${typ(stillOf('cr'))} on a still page (on the balanced profile; <a href="#moving">text while things move</a>). We know no setting for it that we can recommend.</li>`,
  `<li><strong>On the laptop&#8217;s default balanced power profile</strong> every browser is behind tt++ and Mudlet for text on its own: Firefox with ${INSTANT} about ${balGap('ffi')} ms (${typ('bal.ffi.off.u')} against tt++&#8217;s ${typ('bal.tt.mm.u')} and Mudlet&#8217;s ${typ('bal.mud.mm.u')}), Firefox as installed about ${balGap('ff')}, Chromium about ${balGap('cr')}. Those figures are with the weather off. With the weather on, as it is by default, that text takes ${skyRange('bal', 'ffi', 'u')} ms under the three skies in Firefox with ${INSTANT}, ${skyRange('bal', 'cr', 'u')} in Chromium and ${skyRange('bal', 'ff', 'u')} in Firefox as installed. The released version ${fact('m67.rel')} was slower there in Firefox as installed: in a series of its own (${fact('m67.date')}, four runs each, in turns), with the weather on and the sky left to change as it does in play, it showed text on its own in ${fact('m67.ff.sky.rel')} ms, against ${fact('m67.ff.sky.main')} for the build that became this version.</li>`,
];
// Firefox as installed: its typed reply under each sky is as with the weather off, and its text on its own under each sky later than tt++'s.
for (const s of SKIES) {
  assume(`Firefox as installed: the reply to your command under ${s} is as with the weather off`, `perf.ff.${s}.c`, 'perf.ff.off.c', ['level']);
  assume(`Firefox as installed: text on its own under ${s} is behind tt++`, `perf.ff.${s}.u`, 'perf.tt.mm.u', ['behind']);
  assume(`instant paint takes the wait away under ${s}`, `perf.ffi.${s}.u`, `perf.ff.${s}.u`, ['ahead']);
}
assume('Chromium holds the text back while a timer pulses and bars slide', 'bal.cr.timers.u', stillOf('cr'), ['behind']);
{ const [a0, a1] = F('m67.ff.sky.main'), [b0] = F('m67.ff.sky.rel'); if (!(b0 - a1 >= 1 && a0 < a1)) problems.push('M67: the released version is no longer slower in every run by a millisecond or more'); }

// The largest typical difference between the three browser rows (About's first sentence and the short answer):
// every pair, on both profiles, the weather off and under each sky, both kinds of reply, and text while a timer
// pulses and bars slide. Not the Statistics slide: there Firefox as installed is more than a picture behind, which
// both texts say in so many words.
const BROWSERS = ['ffi', 'ff', 'cr'];
let BROWSER_GAP_MAX = null;
function browserGapMax() {
  if (BROWSER_GAP_MAX === null) {
    const gaps = [];
    for (const a of BROWSERS) for (const b of BROWSERS) if (a < b) {
      for (const p of ['perf', 'bal']) for (const x of ['off', ...SKIES]) for (const sc of SC) gaps.push([`${p}.${a}.${x}.${sc}|${p}.${b}.${x}.${sc}`, Math.abs(M(`${p}.${a}.${x}.${sc}`).median - M(`${p}.${b}.${x}.${sc}`).median)]);
      gaps.push([`bal.${a}.timers.u|bal.${b}.timers.u`, Math.abs(M(`bal.${a}.timers.u`).median - M(`bal.${b}.timers.u`).median)]);
    }
    for (const [k, d] of gaps) if (!(d < F('refresh'))) problems.push(`About and the short answer say the browsers' typical figures differ by less than one screen picture, but the typical ${k} differ by ${f1(d)} ms`);
    BROWSER_GAP_MAX = Math.round(Math.max(...gaps.map(([, d]) => d)));
    if (!(BROWSER_GAP_MAX < F('refresh'))) problems.push(`"to about ${BROWSER_GAP_MAX}, under one screen picture": the rounded figure is not under a picture (${F('refresh')} ms): rewrite`);
  }
  return BROWSER_GAP_MAX;
}
// "More only in Firefox as installed while a kill slides": there, and nowhere else among the browsers' states.
if (!(M('bal.ff.stats.u').median - M('bal.cr.stats.u').median > F('refresh'))) problems.push('the short answer says Firefox as installed is more than a picture behind while a kill slides into the Statistics pane: no longer so');
// The headline.
const headline = ttOK
  ? `<strong>As fast as tt++ in the typical reply${wxOK ? '' : ' with the weather off'}${anyAhead ? ', in places faster' : ''}.${MUD.head}${PWL.head}</strong>${steadier ? ` In the slowest tenth it is steadier than tt++ with the weather off; with the weather on it is ${wxTailWords}.` : ''} That takes two things: Firefox with <a href="#instant">${INSTANT}</a> (one setting), and a laptop on its <a href="#power">performance power profile</a>. Without instant paint, in Firefox as installed or in Chromium, it still answers quickly: the typical differences run from a few milliseconds to ${span('gap:browsers:max', `about ${browserGapMax()}`)}, under one screen picture (more only in Firefox as installed while a kill slides into the Statistics pane: <a href="#moving">text while things move</a>), and small next to the time your connection to MUME takes (<a href="#own">see your own numbers</a>). Most players will not notice them.`
  : `<strong>Close to tt++, but not level.${MUD.head}${PWL.head}</strong> Even at its best, in Firefox with <a href="#instant">${INSTANT}</a> on the performance power profile, ${PRODUCT} is behind tt++ in some of what we measured (below).`;
const answer = `<section class="answer" aria-label="The short answer">
<p><strong>Is a browser client fast enough?</strong> ${headline}</p>
<p><strong>${ttOK ? 'Where it is as fast as tt++' : 'At its best'}.</strong> On the performance profile, against tt++ through MMapper, whose own typical reply moves by ${ttSpreadS} ms from run to run:</p>
<ul>
<li><strong>At its best</strong> (Firefox with ${INSTANT}, the weather effects off): ${bestLine('off')}.</li>
${wxOK ? wxLine : ''}
</ul>
<p><strong>Where it is not.</strong></p>
<ul>
${PWL.line}
${MUD.line}
${wxOK ? '' : wxLine}
${notLine.join('\n')}
</ul>
${ckLine}
<p class="where">On one Linux laptop, on its performance power profile unless we say otherwise; the time from the game&#8217;s text reaching the computer to the picture with the text, the network left out: <a href="#how">how we measured</a>, <a href="#limits">what we did not measure</a>.</p>
</section>`;

// Firefox with instant paint: what it costs in power, from the series.
// While text came, weather off and under each sky, both kinds of reply, on both profiles: about as much as as installed.
const wxSky = M('perf.ffi.on.u').sky;
const instantW = `${watts('perf.ffi.off.u')} W against ${watts('perf.ff.off.u')} W as installed with the weather off, and ${watts(`perf.ffi.${wxSky}.u`)} W against ${watts(`perf.ff.${wxSky}.u`)} W under ${SKY_NAME[wxSky]}`;
for (const p of ['perf', 'bal']) for (const x of ['off', ...SKIES]) for (const sc of SC) { const d = meanOf(M(`${p}.ffi.${x}.${sc}`).packageW) - meanOf(M(`${p}.ff.${x}.${sc}`).packageW); if (d > 1.5) problems.push(`the prose says instant paint drew about as much as Firefox as installed while text came: ${p}.${x}.${sc} is ${f1(d)} W more`); }
const movingW = ` With a spell timer pulsing and a group-mate&#8217;s bars sliding it drew ${watts('bal.ffi.timers.u')} W against ${watts('bal.ff.timers.u')} W as installed; while kills slid into the Statistics pane, one before every reply, ${statsW} (both on the balanced profile: <a href="#moving">text while things move</a>).`;

// The second Firefox setting (gfx.vsync.compositor.unobserve-count 0), as installed with and without, text on its
// own, balanced: a night sky (sooner by the rule) and a day sky (level by the rule; the means say a little sooner).
const TIPN = ['bal.ffu.tipnight.u', 'bal.ff.tipnight.u'], TIPD = ['bal.ffu.tipday.u', 'bal.ff.tipday.u'];
assume('the second setting brings the text sooner under a night sky', TIPN[0], TIPN[1], ['ahead']);
assume('the second setting under a day sky: no difference by the rule', TIPD[0], TIPD[1], ['level']);
{ const d = M(TIPD[1]).median - M(TIPD[0]).median; if (!(d >= 1 && d < 3)) problems.push(`the tip says "about ${gapWords(d)} ms sooner on average, not certain" under a day sky: the means differ by ${f1(d)} ms: rewrite`); }
if (!(Math.max(...M(TIPD[0]).medians) > Math.min(...M(TIPD[1]).medians))) problems.push('the tip says the day runs with and without the setting overlap: they do not');
for (const [a, b] of [TIPN, TIPD]) if (Math.abs(meanOf(M(a).packageW) - meanOf(M(b).packageW)) > 0.5) problems.push(`the tip says the processor drew the same with and without the setting: ${a} against ${b} no longer so`);
const tipNightTail = verdict(TIPN[0], TIPN[1], 'slowTenth').v === 'ahead' ? `, and the slowest tenth about ${behindBy(TIPN[1], TIPN[0], 'slowTenth')} ms sooner (${p90(TIPN[0])} against ${p90(TIPN[1])})` : `; the slowest tenth ${p90(TIPN[0])} against ${p90(TIPN[1])}`;
const tipSection = `<h3 id="unobserve">Firefox as installed: a second setting</h3>
<p>If you keep Firefox as installed, a second setting brings the text sooner under a night sky: <code>gfx.vsync.compositor.unobserve-count</code> set to <code>0</code>, in <code>about:config</code> as above, then restart Firefox. We timed text the game sends by itself with the weather on, on the balanced profile, ${nWord(`m:${TIPN[0]}:runs`, M(TIPN[0]).runs)} runs with the setting and ${nWord(`m:${TIPN[1]}:runs`, M(TIPN[1]).runs)} without, in turns:</p>
<ul>
<li><strong>Under a night sky</strong> the text came ${typ(TIPN[0])} ms after it was sent, against ${typ(TIPN[1])} without the setting: about ${behindBy(TIPN[1], TIPN[0])} ms sooner, every run with the setting faster than every run without${tipNightTail}.</li>
<li><strong>Under a day sky</strong> ${typ(TIPD[0])} ms against ${typ(TIPD[1])}: ${span(`delta:${TIPD[0]}|${TIPD[1]}:median`, `about ${gapWords(M(TIPD[1]).median - M(TIPD[0]).median)}`)} ms sooner on average, but the runs with and without it overlap, so by our rule that is no difference we could measure. A small gain, and not a certain one.</li>
<li>The processor drew the same with it and without (${watts(TIPN[0])} W against ${watts(TIPN[1])} W under the night sky).</li>
</ul>
<p>Measured on our laptop: Linux, Wayland, a ${fact('hz')} Hz screen, Firefox ${fact('ver.firefox')}. We did not time it under a cloudy sky, while other things move, or together with <a href="#instant">${INSTANT}</a>; other screens, Windows and macOS were not measured. It applies to every site in that Firefox; to undo, reset the row and restart.</p>
`;

const weatherSection = (() => {
  const off = (w, sc) => `perf.${w}.off.${sc}`, on = (w, sc) => `perf.${w}.on.${sc}`;
  const scene = (w, sc, what) => `${what} (${SKY_NAME[M(on(w, sc)).sky]}) ${typ(on(w, sc))} ms typical against ${typ(off(w, sc))} with the weather off (${stateWords(on(w, sc), off(w, sc))}), ${p90(on(w, sc))} against ${p90(off(w, sc))} in the slowest tenth (${stateWords(on(w, sc), off(w, sc), 'slowTenth')})`;
  // "costs nothing" only where neither scene is later by the rule, in the typical reply or the slowest tenth (r9 F6).
  const free = (w) => SC.every((sc) => ['level', 'ahead'].includes(verdict(on(w, sc), off(w, sc)).v) && ['level', 'ahead'].includes(verdict(on(w, sc), off(w, sc), 'slowTenth').v));
  const item = (w, name) => `<li><strong>${name}:</strong> ${free(w) ? `the weather costs nothing we could measure. ${Cap(scene(w, 'u', 'text on its own'))}` : scene(w, 'u', 'text on its own')}; ${scene(w, 'c', 'the reply to your command')}. The processor drew ${watts(on(w, 'u'))} W against ${watts(off(w, 'u'))} W.</li>`;
  // "Turning them off also saves power": every browser, every sky, both kinds of reply, on both profiles.
  for (const p of ['perf', 'bal']) for (const w of BROWSERS) for (const s of SKIES) for (const sc of SC) if (!(meanOf(M(`${p}.${w}.${s}.${sc}`).packageW) - meanOf(M(`${p}.${w}.off.${sc}`).packageW) >= 1)) problems.push(`the page says the weather off saves power: ${p}.${w}.${s}.${sc} draws less than a watt more than the weather off`);
  return `<h2 id="weather">The weather</h2>
<p>The weather effects are on when you first open ${PRODUCT}. We ran three skies, each left to move as it does in play: a day, a night and a cloudy day; no rain, snow or fog. The chart&#8217;s &#8220;weather on&#8221; is, for each row and bar, the sky with the slowest tenth; the tables have each sky. For each browser, that sky against the weather off:</p>
<ul>
${item('ffi', `Firefox with ${INSTANT}`)}
${item('ff', 'Firefox as installed')}
${item('cr', 'Chromium')}
</ul>
<p>Settings &#8594; Weather effects &#8594; Weather effects turns them all off, which also saves power.</p>`;
})();

// The power section: balanced against performance, from the series.
const gain = (k) => span(`gain:${k}`, f1(M(`bal.${k}`).median - M(`perf.${k}`).median));
const extraW = (k) => span(`extraW:${k}`, f1(meanOf(M(`perf.${k}`).packageW) - meanOf(M(`bal.${k}`).packageW)));
assume('performance is sooner than balanced (Firefox with instant paint)', 'perf.ffi.off.u', 'bal.ffi.off.u', ['ahead']);
assume('performance is not later than balanced (tt++)', 'perf.tt.mm.u', 'bal.tt.mm.u', ['ahead', 'level']);
// Chart 2's caption: which clients are later on balanced by the rule (text on its own). tt++'s own figure moves by
// about its spread, so it is named apart where it is level.
const balLater = (id) => verdict(`bal.${id}.u`, `perf.${id}.u`).v === 'behind';
for (const id of ['ffi.off', 'ff.off', 'cr.off', 'mud.mm', 'mmc.mm']) if (!balLater(id)) problems.push(`chart 2's caption says ${id} is later on balanced: no longer so by the rule`);
const says2 = `On balanced the browsers, Mudlet and MMapper&#8217;s own client are later${balLater('tt.mm') ? ', and tt++ too' : `; tt++ moves by ${span('gain:tt.mm.u', `about ${Math.round(gainOf('tt.mm.u')) || 1}`)} ms, within its own spread from run to run`}. Firefox with ${INSTANT} is about ${span('balGap2:ffi', whole(lohi(['tt.mm', 'mud.mm'].map((t) => M('bal.ffi.off.u').median - M(`bal.${t}.u`).median))))} ms behind both for text on its own.`;

// The way in (limits): a typed command from the key to the wire, where the bench could time it, both profiles.
const k2w = (id) => span(`k2w:${id}`, whole(lohi(['perf', 'bal'].flatMap((p) => M(`${p}.${id}.c`).keyToWire))));
{ const ck = ['perf', 'bal'].flatMap((p) => M(`${p}.ck.mm.c`).keyToWire), tt = ['perf', 'bal'].flatMap((p) => M(`${p}.tt.mm.c`).keyToWire); if (!(ck.length && tt.length && Math.min(...ck) > Math.max(...tt))) problems.push('the limits say the way in is longer for MUME Cockpit for the terminal than for tt++: no longer so in every run'); }
// tt++ connected directly reads as through MMapper (the typical reply), which the method says.
const directSame = ['perf', 'bal'].every((p) => SC.every((sc) => verdict(`${p}.tt.direct.${sc}`, `${p}.tt.mm.${sc}`).v === 'level'));
// The start page at rest: six runs of power, three a side; the page says nothing of it while the ranges overlap.
const START = { ffi: N.start('firefox0'), ff: N.start('firefox') };
const startOverlap = START.ffi.length && START.ff.length && Math.min(...START.ffi) <= Math.max(...START.ff) && Math.min(...START.ff) <= Math.max(...START.ffi);
if (!startOverlap) problems.push('the start page at rest: the two sides no longer overlap; the method says "we say nothing of it": rewrite');
if (START.ffi.length + START.ff.length !== N.meta.startRuns) problems.push('the start page at rest: runs of another client than Firefox, or left out: the method names two sides');
if (N.meta.blockOrder !== 'pbbppbbp') problems.push(`the method says the profiles took turns as performance, balanced, balanced, performance, twice: the blocks are "${N.meta.blockOrder}"`);
if (stricter.length) console.log(`note: level by this build's rule, different by the reducer's (the build's is the stricter): ${stricter.join('; ')}`);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How fast is ${PRODUCT}? Response time beside tt++, Mudlet, powwow and ${MMC}</title>
<meta name="description" content="Measured for MUME players: how soon ${PRODUCT} in Firefox and Chromium shows the game's text, beside ${OTHERS} through MMapper and ${MMC}; where it is as fast, where it is not, and what you can do.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<!-- Built by notes/research/latency/page/build-latency-page.mjs from review/m69-numbers.json, review/m70-numbers.json (MMapper's own client), page/m69-facts.json and page/facts-102.json: change the numbers there, not here. -->
<style>
@font-face { font-family: "Cinzel"; font-weight: 700; font-style: normal; font-display: swap; src: url("fonts/Cinzel-Bold-latin.woff2") format("woff2"); }
@font-face { font-family: "Cormorant Garamond"; font-weight: 500; font-style: normal; font-display: swap; src: url("fonts/CormorantGaramond-Medium-latin.woff2") format("woff2"); }
@font-face { font-family: "Cormorant Garamond"; font-weight: 500; font-style: italic; font-display: swap; src: url("fonts/CormorantGaramond-MediumItalic-latin.woff2") format("woff2"); }
@font-face { font-family: "Cormorant Garamond"; font-weight: 600; font-style: normal; font-display: swap; src: url("fonts/CormorantGaramond-SemiBold-latin.woff2") format("woff2"); }
@font-face { font-family: "DejaVu Sans Mono"; font-weight: 400; font-style: normal; font-display: swap; src: local("DejaVu Sans Mono"), url("fonts/DejaVuSansMono.woff2") format("woff2"); }
@font-face { font-family: "DejaVu Sans Mono"; font-weight: 700; font-style: normal; font-display: swap; src: local("DejaVu Sans Mono Bold"), url("fonts/DejaVuSansMono-Bold.woff2") format("woff2"); }

:root {
  color-scheme: dark;
  --bg: #12100e;
  --panel: ${C.panel};
  --text: ${C.text};
  --dim: ${C.dim};
  --head: #d6bf96;
  --gold: ${C.gold};
  --rule: rgba(255, 200, 130, 0.18);
  --serif: "Cormorant Garamond", Georgia, "Times New Roman", serif;
  --display: "Cinzel", Georgia, "Times New Roman", serif;
  --mono: "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg) radial-gradient(120% 60rem at 50% -10rem, #241d17 0%, rgba(18, 16, 14, 0) 70%) no-repeat;
  color: var(--text);
  font: 500 1.3125rem/1.6 var(--serif);
  font-variant-numeric: lining-nums tabular-nums;
}
main, .top, .foot { max-width: 41rem; margin: 0 auto; padding: 0 1.25rem; }
.top { padding-top: 1.5rem; font: 400 0.8125rem/1.4 var(--mono); }
a { color: var(--gold); text-decoration-thickness: 1px; text-underline-offset: 0.18em; }
a:hover { color: #fff1d8; }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; border-radius: 2px; }
h1 { margin: 2.2rem 0 0.8rem; font: 700 clamp(1.7rem, 5.6vw, 2.6rem)/1.15 var(--display); letter-spacing: 0.03em; color: #fff1d8; text-wrap: balance; }
.sub { margin: 0 0 1.4rem; font-size: 1.1rem; line-height: 1.45; font-style: italic; color: var(--dim); }
h2 { margin: 4rem 0 1.1rem; padding-top: 1.4rem; border-top: 1px solid var(--rule); font: 700 1.3rem/1.3 var(--display); letter-spacing: 0.06em; color: var(--head); text-wrap: balance; }
h3 { margin: 2.2rem 0 0.5rem; font: 600 1.4rem/1.3 var(--serif); font-variant-numeric: lining-nums tabular-nums; color: #fff1d8; }
p { margin: 0 0 1em; text-wrap: pretty; }
strong { font-weight: 600; color: #fff1d8; }
ul, ol { margin: 0 0 1em; padding-left: 1.3em; }
li { margin-bottom: 0.5em; }
code { padding: 0.08em 0.3em; border: 1px solid rgba(255, 214, 160, 0.14); border-radius: 3px; background: rgba(0, 0, 0, 0.3); font: 400 0.72em/1 var(--mono); color: #f0e0c0; overflow-wrap: anywhere; }

.draft { margin: 0 0 1.2rem; padding: 0.6rem 1rem; border: 1px dashed var(--gold); border-radius: 4px; font-size: 1.1rem; line-height: 1.4; color: var(--gold); }

/* The short answer: the one framed block of the page. */
.answer { margin: 1.6rem 0 1rem; padding: 1.1rem 1.4rem 0.3rem; border: 1px solid rgba(233, 196, 124, 0.45); border-radius: 4px; background: var(--panel); }
.answer p { margin-bottom: 0.75em; line-height: 1.45; }
.answer ul { margin: 0 0 0.75em; line-height: 1.4; }
.answer li { margin-bottom: 0.55em; }
.answer .where { font-size: 1.05rem; font-style: italic; color: var(--dim); }

figure { margin: 1.4rem -0.5rem 2rem; padding: 1rem 0.9rem 0.9rem; border: 1px solid var(--rule); border-radius: 4px; background: var(--panel); }
figure h3 { margin: 0 0 0.2rem; font-size: 1.25rem; }
figure .what { margin: 0 0 0.8rem; font-size: 1.05rem; line-height: 1.4; color: var(--dim); }
figure svg { display: block; width: 100%; height: auto; font-family: var(--mono); }
figure svg ${HALO.replace('{', ' { ').replace('}', ' }')}
figure .fn { margin: 0.8rem 0 0; padding: 0.7rem 0 0 1.3em; border-top: 1px solid var(--rule); font-size: 1rem; line-height: 1.4; color: var(--dim); list-style: none; counter-reset: fn; }
figure .fn li { position: relative; margin-bottom: 0.35em; counter-increment: fn; }
figure .fn li::before { content: counter(fn); position: absolute; left: -1.1em; top: -0.25em; font-size: 0.75em; color: var(--gold); }
figure .fn li:nth-child(n+6)::before { content: "\\2022"; top: 0; font-size: 0.9em; }
figcaption { margin-top: 0.8rem; padding-top: 0.7rem; border-top: 1px solid var(--rule); font-size: 1.15rem; line-height: 1.45; }
figcaption b { font-weight: 600; color: var(--gold); }
figure .dl { margin: 0.7rem 0 0; font-size: 1.05rem; color: var(--dim); }

.steps { counter-reset: step; list-style: none; padding: 0; }
.steps li { position: relative; padding-left: 2rem; counter-increment: step; }
.steps li::before { content: counter(step) "."; position: absolute; left: 0; color: var(--gold); font-weight: 600; }
.note { color: var(--dim); font-size: 1.1rem; line-height: 1.5; }

.scroll { margin: 1rem -0.5rem 1.5rem; overflow-x: auto; border: 1px solid var(--rule); border-radius: 4px; background: var(--panel); }
.scroll:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
table { width: 100%; border-collapse: collapse; font: 400 0.8125rem/1.45 var(--mono); }
caption { padding: 0.6rem 0.8rem 0.5rem; text-align: left; font: 600 1.1rem/1.35 var(--serif); font-variant-numeric: lining-nums tabular-nums; color: #fff1d8; caption-side: top; }
th, td { padding: 0.45rem 0.7rem; text-align: right; white-space: nowrap; border-top: 1px solid rgba(255, 200, 130, 0.1); }
th:first-child, td:first-child { text-align: left; white-space: normal; min-width: 11rem; }
thead th { font-weight: 400; color: var(--dim); vertical-align: bottom; }
thead th[scope="colgroup"] { text-align: center; color: var(--text); }
tbody th { font-weight: 400; color: var(--text); }

details { margin: 0 -0.5rem; border-top: 1px solid var(--rule); }
details:last-of-type { border-bottom: 1px solid var(--rule); }
summary { padding: 0.75rem 0.5rem; cursor: pointer; font-weight: 600; color: var(--head); line-height: 1.35; }
summary:hover { color: #fff1d8; }
details[open] > summary { color: #fff1d8; }
details > .in { padding: 0.2rem 0.5rem 1rem; }
details .scroll { margin-left: 0; margin-right: 0; }
details.inline { margin-bottom: 1.2rem; border-bottom: 1px solid var(--rule); }

.foot { margin-top: 4rem; padding-top: 1.4rem; padding-bottom: 4rem; border-top: 1px solid var(--rule); color: var(--dim); font-size: 1.1rem; line-height: 1.5; }

@media (max-width: 30rem) {
  body { font-size: 1.1875rem; }
  h1 { margin-top: 1.4rem; }
  h2 { margin-top: 3rem; font-size: 1.15rem; }
  figure { margin-left: -0.7rem; margin-right: -0.7rem; padding: 0.8rem 0.5rem; }
  .answer { padding: 0.9rem 1rem 0.2rem; }
  details { margin: 0 -0.3rem; }
  details > .in { padding: 0.2rem 0.3rem 1rem; }
}
@media print {
  body { background: #fff; color: #000; }
  .answer, .scroll { background: #fff; border-color: #999; }
  h1, h2, h3, strong, summary, caption, tbody th, figcaption b, .sub, .note, figure .what, figure .fn, .foot { color: #000; }
}
</style>
</head>
<body>
<nav class="top" aria-label="Site"><a href="./">&#8592; Back to ${PRODUCT}</a></nav>
<main>
<h1>How fast is ${PRODUCT}?</h1>
<p class="sub">How soon ${PRODUCT} shows the game&#8217;s text, in Firefox and Chromium, beside ${OTHERS} through MMapper and MMapper&#8217;s own client. ${PRODUCT} as of ${span('meta:date', FACTS.meta.date)} (${span('meta:asOf', AS_OF)}).</p>
${DRAFT ? `<p class="draft" role="note"><strong>Draft.</strong> The numbers on this page are a stub, not measurements. Not for sharing.</p>` : ''}
${figure(CHARTS[0], says1)}
${answer}

<h2 id="do">What you can do</h2>
<p>Nothing, if you like: ${PRODUCT} answers quickly in Firefox and in Chromium as they are. If you want every millisecond, for instance in fast PK on a fast connection, the two settings below help: the performance power profile and Firefox&#8217;s ${INSTANT}.</p>

<h3 id="do-profile">On a laptop: the performance power profile</h3>
<p>Set the laptop&#8217;s power profile to performance while you play. It helps a browser most of all: on our laptop Firefox with ${INSTANT} showed text on its own ${gain('ffi.off.u')} ms sooner than on balanced, tt++ through MMapper ${gain('tt.mm.u')} ms. It draws a little more power (<a href="#power">the power profile</a>).</p>
<p><strong>How.</strong> On Linux: <code>powerprofilesctl set performance</code>, or the power menu of your desktop; <code>powerprofilesctl set balanced</code> puts it back. On Windows and macOS the highest-performance power mode is the likely equivalent; we did not measure it. A desktop computer is probably awake already; we did not measure one.</p>

<h3 id="instant">In Firefox: ${INSTANT}</h3>
<p>One setting, <code>layout.frame_rate</code>, tells Firefox how often to draw. As installed, Firefox waits for the screen&#8217;s next refresh before it shows a new picture, and after your own key press that wait shows: the reply to your command took ${typ('perf.ff.off.c')} ms as installed and ${typ('perf.ffi.off.c')} ms with the setting at <code>0</code>, where Firefox shows a picture as soon as it is ready. We call that ${INSTANT}.</p>
<p>It is easy to try and takes a minute to undo. Three things to know first:</p>
<ul>
<li><strong>It applies to every site in that Firefox</strong>, not only to ${PRODUCT}. We have not measured what it does to other pages or to video. A Firefox profile only for playing keeps it away from them (steps below).</li>
<li><strong>It can cost power while something on the page moves</strong>, because Firefox then draws as often as it can. While text came it drew about as much as Firefox as installed: ${instantW}.${movingW}</li>
<li><strong>Mozilla made it for their own speed tests</strong> and does not support it for daily use. We tested it on Linux only.</li>
</ul>
<ol class="steps">
<li>Type <code>about:config</code> in Firefox&#8217;s address bar and press Enter.</li>
<li>Firefox shows a warning that is the same for all advanced settings. Click &#8220;Accept the Risk and Continue&#8221;.</li>
<li>Type <code>layout.frame_rate</code> in the search box. One row appears, with the value <code>-1</code>.</li>
<li>Double-click the row, type <code>0</code> and press Enter. The row turns bold: that means it is changed.</li>
<li>Close Firefox completely and open it again.</li>
</ol>
<p><strong>To undo:</strong> open the same row and click the arrow at its right end (Reset), or type <code>-1</code>. Restart Firefox. <strong>Undo it if</strong> videos or other sites stutter, the fan runs more, or the battery drains faster than you like.</p>
<details class="inline">
<summary>Keep the setting away from your other sites: a Firefox profile only for playing</summary>
<div class="in">
<p>A profile is a separate Firefox with its own settings, bookmarks and logins. The setting then touches nothing but your game.</p>
<ol class="steps">
<li>Type <code>about:profiles</code> in the address bar and press Enter.</li>
<li>Click &#8220;Create a New Profile&#8221; and name it, for example MUME.</li>
<li>Find the new profile in the list and click &#8220;Launch profile in new browser&#8221;.</li>
<li>In that new window, do the steps above and open ${PRODUCT} there.</li>
</ol>
<p><strong>To undo:</strong> open <code>about:profiles</code> in your usual Firefox and click &#8220;Remove&#8221; under the MUME profile. Your usual profile was never changed.</p>
</div>
</details>

${tipSection}<h3>Chromium, Chrome and Edge</h3>
<p>We know no setting for Chromium that we can recommend. Chrome and Edge are built on Chromium; we did not measure them. Chromium answers quickly as it is; if you want every millisecond, use Firefox with ${INSTANT}.</p>

<h3 id="own">See your own numbers</h3>
<p>Type <code>#perf report</code> in ${PRODUCT}. The row <code>cmd -&gt; first reply</code> is the time from a command leaving to the next thing the game sends: your connection and the game&#8217;s own wait together. It is usually many times larger than anything on this page, and a better connection gives you more than any setting here.</p>

${movingSection}

${weatherSection}

<h2 id="power">The power profile</h2>
<p>A laptop&#8217;s power profile decides how quickly its processor wakes up. Our laptop starts on <em>balanced</em>, as many do. Every figure in the short answer is on <em>performance</em> unless it says otherwise; here is the same chart on balanced, on the same scale.</p>
${figure(CHARTS[1], says2)}
<p>What performance costs: while text came, the processor drew ${extraW('ffi.off.u')} W more in Firefox with ${INSTANT}, ${extraW('ff.off.u')} W more as installed, ${extraW('cr.off.u')} W more in Chromium and ${extraW('tt.mm.u')} W more for tt++ through MMapper (weather off, text on its own). Another laptop may gain less, or nothing.</p>
${fullTable('bal')}

<h2 id="how">How we measured</h2>
<p>A small server on the same laptop stood in for the game and sent each client the same text, again and again. For <em>text on its own</em> it sent a few lines of game text (vitals and a room) by itself; for <em>your command</em> a tool typed a command into the client, and the server answered ${fact('replyDelay')} ms later. The clock starts when the server sends that answer, so no figure holds the link to the game: the wait of ${fact('replyDelay')} ms stands for an ordinary link to MUME, and over a much slower link the reply would come to a page that has had longer to come to rest, somewhere between the two kinds of reply. We timed each reply from the moment the server sent it to the moment the client handed its finished picture, with the new text in it, to the system (the Wayland compositor), which shows it at the screen&#8217;s next refresh. ${fact('sends')} replies a run, ${fact('sendsSky')} under a sky, the first not counted${N.meta.missing > 0 ? `, and a reply for which the rule below found no picture left out (at most ${nWord('meta:missing', N.meta.missing)} in a run)` : ''}; the typical reply is the middle one of a run, and the slowest tenth the time that one reply in ten took longer than. Each figure is the mean of ${nWord('meta:runsMain', RUNS_MAIN)} runs, or of ${nWord('meta:runsFew', RUNS_FEW)} for ${TERM}, powwow, the clients with a load and tt++ taking GMCP. The two power profiles took turns in blocks of runs (performance, balanced, balanced, performance, and the same again), with each client and state once in a block, in shuffled order; those with ${nWord('meta:runsFew', RUNS_FEW)} runs were in every other block. Mains power, the machine at rest, nothing else open. ${metaNum('runs')} runs in all, ${N.meta.invalid ? `${metaNum('invalid')} of them left out` : 'none left out'}. MMapper&#8217;s own client was measured afterwards, the same evening, in a short series of its own in the same turns, ${nWord('meta:runs70', RUNS_70)} runs a bar, with tt++ through MMapper run again beside it as the check: tt++ read within ${span('m70:tie', f1(TIE70))} ms of the main series in every figure, so the two series stand on one chart. ${span('meta70:runs', `${N70.meta.runs}`)} runs, ${N70.meta.invalid ? `${span('meta70:invalid', `${N70.meta.invalid}`)} of them left out` : 'none left out'}.</p>
<p><strong>When and on what.</strong> ${span('meta:day', DATE)}, in one sitting (MMapper&#8217;s own client that evening), on a ${fact('hw.laptop')}, a ${fact('hw.screen')} screen at ${fact('hz')} Hz, Hyprland ${fact('ver.hyprland')}. ${PRODUCT} was a plain production build of ${span('meta:asOf', AS_OF)} (commit <code>${N.meta.commit}</code>).</p>
<p>tt++ ${fact('ver.tt')} and powwow ${fact('ver.powwow')} (built from its source, with no definition file) ran in kitty ${fact('ver.kitty')}, and so did ${TERM} ${fact('ver.cockpit')}, started as its own guide says, with its panes idle; Mudlet ${fact('ver.mudlet')} ran with a new profile. All went through MMapper ${fact('ver.mmapper')}, whose window stayed on screen as a small floating window over the client (about a tenth of the screen, its map drawn), as many play; tt++ also connected directly${directSame ? ', and read the same' : ''}. MMapper&#8217;s own client is the client panel built into the same MMapper; for it MMapper&#8217;s window was drawn, with its map beside the text, as MMapper opens it. Mudlet runs as an ${span('name:x11', 'X11')} program; what is timed is the picture its Xwayland hands to the desktop, the same point as for the other clients. ${PRODUCT} ran in Firefox ${fact('ver.firefox')} and Chromium ${fact('ver.chromium')}, each in a new browser profile.</p>
<p><strong>The skies.</strong> With the weather on the page ran with the settings it has when you first open it, and nothing held its sky still: for the day and the night the game&#8217;s clock on the page was set to noon or to an hour before midnight and left to run, and for the cloudy day the stand-in server said that the weather was cloudy. No rain, snow or fog came.</p>
<p><strong>How the setup differs between the clients.</strong> Firefox &#8220;as installed&#8221; means its drawing settings as installed: it ran from a new profile with a few settings of the test (no first-run pages, a finer page clock) and was driven by a test tool, as Chromium was; every client ran with its protocol log to the system switched on, which is how the pictures are timed. For a browser we do not read the pixels: its picture is found by a rule, the first one handed over that covers the text (in Firefox the whole window, in Chromium the pane with the text) a few milliseconds after the page&#8217;s own mark that the text is in; for the clients in kitty the clock stops at the first picture after the send, for Mudlet at the first picture that holds its text area, and for MMapper&#8217;s own client at the first picture of its window larger than its blinking text cursor. The terminal clients went through MMapper, which talks ${span('name:tls', 'TLS')} to the server; the browser went straight to it by WebSocket. Mudlet ran in an X server of its own inside the desktop (a rootful Xwayland). The chart&#8217;s tt++ and Mudlet took no GMCP; tt++ taking it read the same.</p>
<p><strong>With a load.</strong> tt++, Mudlet and powwow also ran with a load like ${TERM}&#8217;s: as many triggers, aliases and highlights and a log of every line, and for tt++ and Mudlet its GMCP handlers too (powwow turns GMCP down). With the load each read the same as without it, so the chart has their bare rows.</p>
<p><strong>Things that move.</strong> After the chart&#8217;s runs, on the balanced profile with the weather off, we timed text on its own while a spell timer pulsed and a group-mate&#8217;s bars moved three times a second, and while a kill slid into the Statistics pane before every reply: ${nWord('m:bal.ffi.timers.u:runs', M('bal.ffi.timers.u').runs)} runs for each browser and state. The second Firefox setting ran with and without, in turns, under a day and a night sky. ${Cap(nWord('meta:startRuns', N.meta.startRuns))} more runs read the processor&#8217;s power on the start page at rest, ${nWord('start:ffi', START.ffi.length)} with ${INSTANT} and ${nWord('start:ff', START.ff.length)} as installed: the two sides overlap, so we say nothing of the start page.</p>
<p><strong>When we call two figures level.</strong> We say that one client is ahead of another only where every run of the one was faster than every run of the other and the two differ by a millisecond or more, and by more than either client&#8217;s own spread from run to run. Otherwise we say there is no difference we could measure.</p>

<h2 id="limits">What we did not measure</h2>
<ul>
<li><strong>One machine.</strong> One Linux laptop with a ${fact('hz')} Hz screen. Windows, macOS, other graphics cards, faster screens and desktop computers were not measured, and may differ.</li>
<li><strong>The picture handed over, not the light.</strong> The clock stops when the window&#8217;s picture is handed to the system. The screen then shows it at its next refresh, up to ${fact('refresh')} ms later. So a client&#8217;s time counts as the odds that its picture just misses a refresh and waits for the next one: a few milliseconds are a small chance, and every client we measured has some, as its slowest tenth shows (tt++ ${p90('perf.tt.mm.u')} against a typical ${typ('perf.tt.mm.u')} ms, Mudlet ${p90('perf.mud.mm.u')} against ${typ('perf.mud.mm.u')}, Firefox with ${INSTANT} ${p90('perf.ffi.off.u')} against ${typ('perf.ffi.off.u')}).</li>
<li><strong>No network and no game.</strong> A stand-in on the same laptop answered. Your connection and the game&#8217;s own timing come on top, the same for every client.</li>
<li><strong>MMapper small.</strong> Beside tt++, Mudlet, powwow and ${TERM}, MMapper&#8217;s window was a small floating window with its map; with a larger map window, or a map that moves with every reply, it may cost more.</li>
<li><strong>Only the way in.</strong> The time from your key press, alias or trigger to the command leaving the client is not in any figure. For ${TERM} it is longer than for tt++: ${k2w('ck.mm')} ms through its input pane in our runs, against ${k2w('tt.mm')} for tt++.</li>
<li><strong>One reply at a time, panes at rest.</strong> The replies came one at a time, a few lines each, not in the bursts of a large fight. ${TERM}&#8217;s panes were idle; in a fight they redraw too. ${PRODUCT} in the browser had no player&#8217;s triggers loaded (tt++, Mudlet and powwow with a load read the same as bare).</li>
<li><strong>Another terminal.</strong> tt++, powwow and ${TERM} ran in kitty; in another terminal they may differ.</li>
<li><strong>The weather.</strong> A day, a night and a cloudy day. Rain, snow, fog and lightning were not in this series, nor were the balloons, which are off unless you turn them on.</li>
<li><strong>Other things that move.</strong> We timed a pulsing spell timer with a group-mate&#8217;s bars, and a kill sliding into the Statistics pane, on the balanced profile only and for text on its own only. Nothing else that moves on the page was timed, and the start page not at all.</li>
<li><strong>A faster processor setting than performance</strong> (the processor&#8217;s own governor) was not tried.</li>
<li><strong>What happens inside Firefox and Chromium</strong> is our reading of the measurements, not something their makers have confirmed.</li>
</ul>

<h2 id="tables">All numbers</h2>
<p class="note">Milliseconds from the reply leaving the stand-in server to the picture with the text handed over, and the processor&#8217;s power (watts) while the replies came. A range is the lowest and the highest run. The balanced table is in <a href="#power">the power profile</a>, the table of things that move in <a href="#moving">text while things move</a>.</p>
${fullTable('perf')}
<details id="check">
<summary>Check it yourself: each run&#8217;s figures and the tools</summary>
<div class="in">
<p>Each run&#8217;s typical and slowest-tenth figure, and the tools, are in the source under <code>notes/research/latency/</code>: <a href="${FACTS.meta.repo}">github.com/Khazdul/webcockpit</a>; the per-reply logs are not published.</p>
<ul>
<li><code>review/m69-numbers.json</code>: every run behind this page; <code>page/m69-facts.json</code>: the same series&#8217; figures for things that move, as its reducer wrote them; <code>page/facts-102.json</code>: the versions, the machine and the one comparison with the released version, each with its source.</li>
<li><code>commit-bench.mjs</code>: the measuring tool; <code>series-102-m69.sh</code> made the runs, <code>m69-numbers.mjs</code> reduced them; <code>loaded/</code> holds the loaded profiles of tt++, Mudlet and powwow.</li>
<li><code>page/build-latency-page.mjs</code> builds this page from those three files.</li>
</ul>
</div>
</details>
</main>
<footer class="foot">
<p>${PRODUCT} is an independent client for MUME and is not made or endorsed by MUME. tt++, Mudlet, powwow, MMapper, kitty, Firefox and Chromium belong to their makers; we measured them as installed and thank them for their work.</p>
</footer>
</body>
</html>
`;
// ---------------------------------------------------------------- About's RESPONSE TIME
// About (src/chrome/frames/about.tsx) is plain text in its own format: a heading, paragraphs and `  key  text` rows.
// The source must hold exactly this text: `--about` prints it. Stage 100 goal 4 (the owner, 2026-12-08): no "our
// laptop", no Linux or other system's name, no unobserve-count (those are the report's); a few sentences, then two
// rows, Firefox and Chromium (the `  key  text` rows of WHAT IS INSIDE: no heading of their own, so the contents rail
// is unchanged), then the report. Stage 101 (the owner's yes, 2026-12-09): the calmer opening, word for word; both
// browsers answer quickly, the differences small next to the connection; instant paint and the performance power mode
// for those who want every millisecond. Release review 2026-12-09 (the owner's yes to each, ADR 0192 addendum): the
// typical differences are under one screen picture (a few milliseconds to about N, from the data), and it is then
// level with tt++ and within about 2 ms of Mudlet (not "on a par": parWords). Stage 102 (M69): the same sentences,
// every figure and word of size from the one series on the final product.
// Not "Firefox is a little faster than Chromium": as installed it is sooner on a still page and later for the reply
// to your own command and while things move (the checks below).
// Per terminal client, level by the rule or within a few ms (at most 3): the build fails beyond that. powwow is not
// one of them: it is faster than every client (no tick), which the report says.
const PAR = [['tt', 'tt++'], ['mud', 'Mudlet']];
const parWords = PAR.map(([id, name]) => {
  if (SC.every((sc) => verdict(`perf.ffi.off.${sc}`, `perf.${id}.mm.${sc}`).v === 'level')) return `level with ${name}`;
  const d = Math.max(...SC.map((sc) => Math.abs(M(`perf.ffi.off.${sc}`).median - M(`perf.${id}.mm.${sc}`).median)));
  if (d > 3) problems.push(`About says ${PRODUCT} with instant paint is within a few ms of ${name}, but they differ by ${f1(d)} ms`);
  return `within about ${Math.round(d)} ms of ${name}`;
}).join(' and ');
// "The typical differences we measured are under one screen picture (a few milliseconds to about N)": browserGapMax()
// above checks every pair of browser rows and gives N, the largest.
// The Firefox row: as installed, on a still page, text on its own a few milliseconds before Chromium (ahead by the
// rule, under a quarter of a picture, on both profiles); the reply to your own command and text while something moves
// (each sky, a pulsing timer with sliding bars) after it or level, never ahead; after it by the rule on the
// performance profile and while the timer pulses.
for (const p of ['perf', 'bal']) {
  assume(`About: on a still page Firefox as installed shows text on its own before Chromium (${p})`, `${p}.ff.off.u`, `${p}.cr.off.u`, ['ahead']);
  if (picWords(lohi([M(`${p}.cr.off.u`).median - M(`${p}.ff.off.u`).median])) !== null) problems.push(`About says Firefox as installed is a few milliseconds before Chromium on a still page (${p}): more than a quarter of a picture`);
  assume(`About: Firefox as installed is no sooner than Chromium for your command (${p})`, `${p}.ff.off.c`, `${p}.cr.off.c`, ['behind', 'level']);
  for (const s of SKIES) for (const sc of SC) assume(`About: Firefox as installed is no sooner than Chromium under ${s} (${p} ${sc})`, `${p}.ff.${s}.${sc}`, `${p}.cr.${s}.${sc}`, ['behind', 'level']);
}
assume('About: Firefox as installed is after Chromium for your command (performance)', 'perf.ff.off.c', 'perf.cr.off.c', ['behind']);
for (const s of SKIES) assume(`About: Firefox as installed is after Chromium while the sky moves (performance, ${s})`, `perf.ff.${s}.u`, `perf.cr.${s}.u`, ['behind']);
assume('About: Firefox as installed is after Chromium while a timer pulses and bars slide', 'bal.ff.timers.u', 'bal.cr.timers.u', ['behind']);
// How far after Chromium: every Firefox-as-installed-minus-Chromium gap of the row's claim (your command with the
// weather off; both kinds of reply under each sky; on both profiles; and the timer with the bars), the largest in ms
// and as a share of a screen picture. The Statistics slide is apart: "and more".
const ffAfterCrGaps = [
  ...['perf', 'bal'].flatMap((p) => [M(`${p}.ff.off.c`).median - M(`${p}.cr.off.c`).median, ...SKIES.flatMap((s) => SC.map((sc) => M(`${p}.ff.${s}.${sc}`).median - M(`${p}.cr.${s}.${sc}`).median))]),
  M('bal.ff.timers.u').median - M('bal.cr.timers.u').median,
];
const ffAfterCrMax = Math.max(...ffAfterCrGaps);
// A share of a picture in words, each word within a twentieth of a picture of what it says (stage 102: 0.6 of a
// picture is "more than half", not "two thirds").
const shareWords = (r) => (r >= 0.45 && r < 0.55 ? 'half a screen picture' : r >= 0.55 && r < 0.63 ? 'more than half a screen picture' : r >= 0.63 && r < 0.71 ? 'two thirds of a screen picture' : r >= 0.71 && r < 0.8 ? 'three quarters of a screen picture' : null);
if (!shareWords(ffAfterCrMax / PIC_MS)) problems.push(`About: Firefox as installed after Chromium by up to ${f1(ffAfterCrMax)} ms: no word for that share of a picture, rewrite`);
const ffAfterCr = `up to about ${Math.round(ffAfterCrMax)} ms (${shareWords(ffAfterCrMax / PIC_MS)})`;
// (About does not name the Statistics slide, where Firefox as installed is further behind: the owner's word, 2026-12-10; the report does.)
if (!(ffAfterCrMax < PIC_MS)) problems.push(`About: Firefox as installed after Chromium by ${f1(ffAfterCrMax)} ms, a picture or more: rewrite`);
// "If you want every millisecond ... use Firefox with instant paint": it is ahead of Chromium and of Firefox as
// installed for the reply to your own command, and no later than either for text on its own (performance).
for (const w of ['ff', 'cr']) {
  assume(`About: instant paint is ahead of ${w} for your command`, 'perf.ffi.off.c', `perf.${w}.off.c`, ['ahead']);
  assume(`About: instant paint is no later than ${w} for text on its own`, 'perf.ffi.off.u', `perf.${w}.off.u`, ['ahead', 'level']);
}
// "... and set the computer's power mode to performance: it is then level with ..." (r27 F1): the PAR check above reads
// perf.* only; on balanced instant paint is further behind, which is why the sentence names the mode.
if (!PAR.every(([id]) => SC.some((sc) => Math.abs(M(`bal.ffi.off.${sc}`).median - M(`bal.${id}.mm.${sc}`).median) > Math.abs(M(`perf.ffi.off.${sc}`).median - M(`perf.${id}.mm.${sc}`).median)))) problems.push('About names the performance mode for "level with tt++", but balanced is no further from tt++ and Mudlet: the condition may go');
const KV = (key, text) => `  ${key.padEnd(16)}${text}`;
// The connection clause ("small next to the time your connection to MUME takes") is the owner's judgment, not a
// checked claim (no RTT series; r35 F5).
const ABOUT = `RESPONSE TIME
${PRODUCT} answers quickly in both Firefox and Chromium: the typical differences we measured are under one screen picture (a few milliseconds to about ${browserGapMax()}), and small next to the time your connection to MUME takes. Most players will not notice them. If you want every millisecond, for instance in fast PK on a fast connection, use Firefox with instant paint and set the computer's power mode to performance: it is then ${parWords}.
${KV('Firefox', `As installed, Firefox shows text the game sends by itself on a still page a few milliseconds before Chromium; the reply to your own command, and text while something on the page moves, come ${ffAfterCr} after Chromium. Instant paint makes Firefox show each new picture as soon as it is ready instead of waiting for the screen's next refresh: type about:config in the address bar, accept the warning, search for layout.frame_rate and set it to 0, then restart Firefox. It applies to every site in that Firefox; set it back to -1 to undo.`)}
${KV('Chromium', `Chromium answers quickly as it is; we know no setting for it that we can recommend. The performance power mode helps here too.`)}
The report has every figure and how we measured: latency.html
`;
// A few sentences (the owner): at most four in the paragraphs, three in each row.
{
  const n = (t) => (t.match(/[.!?](?= |$)/g) ?? []).length;
  const body = ABOUT.split('\n').slice(1).filter((l) => l.trim() !== '');
  if (body.filter((l) => !l.startsWith('  ')).reduce((a, l) => a + n(l), 0) > 4) problems.push('About: more than four sentences outside the two rows (the owner: a few sentences)');
  for (const l of body.filter((x) => x.startsWith('  '))) if (n(l) > 3) problems.push(`About: more than three sentences in the row "${l.trim().split(/ {2,}/)[0]}"`);
  if (body.filter((l) => l.startsWith('  ')).map((l) => l.trim().split(/ {2,}/)[0]).join(',') !== 'Firefox,Chromium') problems.push('About: the rows must be Firefox and Chromium');
}
// The owner (stage 100 goal 4): no "our laptop", no system's name, no unobserve-count in About.
if (/\bour laptop\b|\bLinux\b|\bWayland\b|\bWindows\b|\bmacOS\b|unobserve-count|powerprofilesctl/i.test(ABOUT)) problems.push('About names the laptop, a system or unobserve-count: those belong in the report');
assume('About: every client is slower on balanced (instant paint)', 'bal.ffi.off.u', 'perf.ffi.off.u', ['behind']);
assume('About: the performance power mode helps Chromium too', 'perf.cr.off.u', 'bal.cr.off.u', ['ahead']);

// Nothing dead: every fact of facts-102.json is printed or read by a check.
for (const k of Object.keys(FACTS.facts)) if (!used.has(`fact:${k}`)) problems.push(`facts-102.json has a fact the page does not use: "${k}"`);
// ---------------------------------------------------------------- checks and output
// No figure may be typed into the prose: every digit outside a data-ref span, a <code>, the SVGs and the head is reported.
const proseOnly = html
  .replace(/<head>[\s\S]*?<\/head>/, '')
  .replace(/<svg[\s\S]*?<\/svg>/g, '')
  .replace(/<code>[\s\S]*?<\/code>/g, '')
  .replace(/<li data-ref="chart:[^"]*"[\s\S]*?<\/li>/g, '') // the chart's footnotes: their figures are set in where they are made
  .replace(/<span[^>]*data-ref="[^"]*"[^>]*>[\s\S]*?<\/span>/g, '')
  .replace(/<a href="[^"]*"/g, '<a ')
  .replace(/&#\d+;/g, '')
  .replace(/<[^>]+>/g, ' ');
for (const m of proseOnly.matchAll(/[^.!?\n]*\d[^.!?\n]*/g)) problems.push(`a digit in the prose that is not a data reference: "${m[0].trim().slice(0, 90)}"`);
if (/<script/i.test(html)) problems.push('the page has a <script>');
if (/on the screen(?![’'s])/i.test(proseOnly)) problems.push('the prose says "on the screen": the clock stops at the picture handed over');
if (/with the setting\b/.test(ABOUT) || /Firefox with the setting/.test(html)) problems.push('"with the setting": the owner\'s name for it is "instant paint"');
if (N.meta.invalid) console.log(`note: ${N.meta.invalid} INVALID run(s) in the numbers file, left out of every figure`);
if (DRAFT) problems.push(`the numbers file is a stub (${N.meta.stub}): the page is a draft`);
// The main chart comes first, near the top (stage 99 goal 4): the page's first figure, before the short answer and
// before any section.
{
  const first = html.indexOf('<figure'), main = html.indexOf('<figure id="chart-1">');
  if (first < 0 || first !== main || main > html.indexOf('<section class="answer"') || main > html.indexOf('<h2')) problems.push('the main chart is not the first thing after the title: it must stay first, before the short answer');
}
// About has no chart any more (stage 99 goal 4).
if (/^\[figure /m.test(ABOUT)) problems.push('About has a [figure] line: the owner wants no chart there');
if (pending.length) {
  console.error(`pending (${pending.length}):\n- ${pending.join('\n- ')}`);
  if (FINAL) problems.push(`--final: ${pending.length} pending item(s) above`);
}

if (argv.includes('--about')) { process.stdout.write(ABOUT); process.exit(0); }
if (!readFileSync(join(root, 'src', 'chrome', 'frames', 'about.tsx'), 'utf8').includes(ABOUT)) problems.push("About's RESPONSE TIME section (src/chrome/frames/about.tsx) is not the text built from the data: see --about");
const shares = CHARTS.map((def) => [def, standaloneSvg(def, 'share', 1140 / 760)]); // drawn (and checked) with --check too
if (!CHECK_ONLY) {
  writeFileSync(join(root, 'public', 'latency.html'), html);
  mkdirSync(join(here, 'out'), { recursive: true });
  for (const [def, svg] of shares) writeFileSync(join(here, 'out', `${def.file}.svg`), svg);
  console.log(`public/latency.html: ${html.length} bytes; ${CHARTS.length} charts as SVG in notes/research/latency/page/out/`);
} else console.log(`--check: nothing written (public/latency.html would be ${html.length} bytes)`);
console.log(`numbers: ${NUMBERS_FILE} and ${NUMBERS70_FILE}${DRAFT ? ' (STUB)' : ''}; ${used.size} keys used; ${(html.match(/data-verdict=/g) ?? []).length} verdicts printed`);
if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exitCode = 1; }
else console.log('claims check: clean (no stray digit, every stated direction carried by the data, no chart text collides, About is the text built from the data)');
