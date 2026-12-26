#!/usr/bin/env node
// Builds public/latency.html (the latency report; since stage 102 every figure on it is from one series on the final
// product, M69: ADR 0192's addendum of 2026-12-10; one chart row, MMapper's own client, from a short series of its own
// the same evening, M70, under a condition checked below: ADR 0192's second addendum), its charts as standalone SVG files (out/, made into PNG by
// render-charts.mjs) and About's RESPONSE TIME text (two ways to play, the desktop app and the browser; no chart, no
// platform).
//
//   node notes/research/latency/page/build-latency-page.mjs [--numbers FILE] [--numbers70 FILE] [--numbers71 FILE] [--numbers72 FILE] [--about] [--check] [--final]
//     --about  print About's RESPONSE TIME text and stop (paste it into src/chrome/frames/about.tsx)
//     --html   print the page and stop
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
//   - facts-107.json beside this file: what is not a run of the series (the page's name and version, the machine, the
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
const FACTS = JSON.parse(readFileSync(join(here, 'facts-107.json'), 'utf8'));
// The reducer's own facts (m69-numbers.mjs writes the file; nobody edits it): checked against this build's own
// reduction of the runs, further down, and printed nowhere.
const M69_FACTS = JSON.parse(readFileSync(join(here, 'm69-facts.json'), 'utf8')).facts;
const NUMBERS_FILE = argOf('--numbers') ?? join(here, '..', 'review', 'm69-numbers.json');
const NUMBERS70_FILE = argOf('--numbers70') ?? join(here, '..', 'review', 'm70-numbers.json');
const NUMBERS72_FILE = argOf('--numbers72') ?? join(here, '..', 'review', 'm72-numbers.json');
const NUMBERS71_FILE = argOf('--numbers71') ?? join(here, '..', 'review', 'm71-numbers.json');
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
// M71 (stage 107): the released desktop app, with powwow and tt++ through MMapper again as the check.
const N71 = loadNumbers(NUMBERS71_FILE);
// M72 (stage 107): Firefox and Chromium with the released 0.35.0, the night of M71; the charts' browser rows.
const N72 = loadNumbers(NUMBERS72_FILE);
const DRAFT = N.meta.stub !== null || N70.meta.stub !== null || N71.meta.stub !== null || N72.meta.stub !== null;

// ---------------------------------------------------------------- keys
// A measurement key: "<profile>.<who>.<where>.<scene>", e.g. perf.ffi.off.u, bal.tt.mm.c, perf.cr.on.u.
//   profile perf | bal
//   who     ffi (Firefox, instant paint) | ff (Firefox as installed) | ffu (as installed with the second setting; the
//           movers' tip states only) | cr (Chromium) | tt (tt++) | ttl (tt++ with a load) | mud (Mudlet) | mudl (Mudlet
//           with a load) | ck (MUME Cockpit for the terminal) | pw, pwl (powwow bare and with a load) | mmc (MMapper's
//           own client, its Client Panel: from M70, every other who from M69)
//           app (the desktop app) and pwx (powwow through MMapper beside it), both from M71 | ff9, cr9 (the browsers as M69
//           read them; ff and cr are M72's but for the movers)
//   where   off | day | night | cloudy | on (the sky with the slowest tenth of the three, for that row and scene)
//           | mm (through MMapper) | direct | gmcp (through MMapper, taking GMCP: the reference of ck, ttl, pw, pwl)
//           | timers | stats | tipday | tipnight (things that move: bal, scene u only)
//   scene   u (text on its own) | c (the reply to the player's own command)
const PROFILE = { perf: 'performance', bal: 'balanced' };
const WHO = { ffi: 'firefox0', ff: 'firefox', ffu: 'firefoxu', cr: 'chromium', tt: 'tt++', ttl: 'tt++ loaded', mud: 'mudlet', mudl: 'mudlet loaded', ck: 'cockpit', pw: 'powwow', pwl: 'powwow loaded', mmc: 'mmapper client', app: 'desktop', pwx: 'powwow', ff9: 'firefox', cr9: 'chromium' };
/** The one who read from M70; the rest are M69's. */
const FROM70 = new Set(['mmc']);
/** ... and from M71. */
const FROM71 = new Set(['app', 'pwx']);
/** The browsers' chart rows are M72's; their movers, and the still page beside those (who "ff9", "cr9"), M69's. */
const FROM72 = new Set(['ff', 'cr']);
const MOVERS = new Set(['timers', 'stats']);
const sourceOf = (who, where) => (FROM70.has(who) ? N70 : FROM71.has(who) ? N71 : FROM72.has(who) && !MOVERS.has(where) ? N72 : N);
const WHERE = { mm: 'mmapper', direct: 'direct', gmcp: 'mmapper-gmcp', off: 'off', day: 'day', night: 'night', cloudy: 'cloudy', timers: 'timers', stats: 'stats', tipday: 'tipday', tipnight: 'tipnight', play: 'play' };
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
    for (const s of SKIES) { const x = sourceOf(who, s).cell(PROFILE[p], WHO[who], s, scene); if (x && (!best || x.slowTenth > best.slowTenth)) best = { ...x, sky: s }; }
    m = best;
  } else m = sourceOf(who, where).cell(PROFILE[p], WHO[who], WHERE[where], scene);
  if (!m) throw new Error(`the numbers file has no runs for "${key}"`);
  memo.set(key, m);
  return m;
}
function F(key) {
  const f = FACTS.facts[key];
  if (!f) throw new Error(`facts-107.json has no fact "${key}"`);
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

// M71 beside M69 (stage 107): the desktop app was measured thirteen days later. It may stand on M69's charts only while
// powwow and tt++ through MMapper, run again in the same turns, read as M69's: within a millisecond, the least the page
// calls a difference (set before the series ran), in every profile, scene, typical reply and slowest tenth.
// One figure read further off, powwow's typical reply to a typed command on balanced (M69 has two runs of it, 3.1 and
// 3.9 ms). The limit was not moved: the page tells of it, and the app is called as fast as powwow only where that holds
// against powwow of both series (who "pw" and "pwx").
const TIE71_MS = 1;
const TIE71_TOLD = ['balanced powwow c median'];
const over71 = [];
const tie71 = [];
for (const profile of Object.values(PROFILE)) for (const sc of ['u', 'c']) for (const client of ['powwow', 'tt++']) {
  const a = N.cell(profile, client, 'mmapper', sc), b = N71.cell(profile, client, 'mmapper', sc);
  if (!a || !b) { problems.push(`M71 beside M69: no ${client} through MMapper for ${profile} ${sc}`); continue; }
  for (const which of ['median', 'slowTenth']) {
    const d = b[which] - a[which];
    if (Math.abs(d) > TIE71_MS && TIE71_TOLD.includes(`${profile} ${client} ${sc} ${which}`)) { over71.push(`${profile} ${client} ${sc} ${which}`); continue; }
    tie71.push(Math.abs(d));
    if (!(Math.abs(d) <= TIE71_MS)) problems.push(`M71 beside M69: ${client} through MMapper, ${profile} ${sc} (${which}), reads ${d.toFixed(2)} ms from M69's (more than ${TIE71_MS})`);
  }
}
if (over71.join() !== TIE71_TOLD.join()) problems.push(`M71 beside M69: the page tells of ${TIE71_TOLD.join(', ')} as further off than ${TIE71_MS} ms; now it is: ${over71.join(', ') || 'none'}`);
const TIE71 = Math.ceil(Math.max(...tie71) * 10 - 1e-9) / 10;
// Its ninth block is one run made again (the bench lost its pictures at midnight UTC).
if (N71.meta.blockOrder !== `${N.meta.blockOrder}p`) problems.push(`M71's blocks are "${N71.meta.blockOrder}", M69's "${N.meta.blockOrder}": the page says the same turns`);
if (N71.meta.mmapper.join() !== N.meta.mmapper.join()) problems.push(`MMapper versions: M69 ${N.meta.mmapper}, M71 ${N71.meta.mmapper}`);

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
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dayOf(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  if (!y || !MONTH[m - 1] || !d || String(date).length !== 10) throw new Error(`the numbers file's date is not one day: "${date}"`);
  return `${d} ${MONTH[m - 1]} ${y}`;
}
const DATE = dayOf(N.meta.date);
/** M71 ran past midnight. */
const [D71A, D71B] = N71.meta.date.split(', ');
// The night's two days as one range, "23–24 December 2026" (the same month: checked).
if (D71B && D71A.slice(0, 7) !== D71B.slice(0, 7)) problems.push('M71 spans two months: write its date another way');
const DATE71 = D71B ? `${dayOf(D71A).split(' ')[0]}–${dayOf(D71B)}` : dayOf(D71A);
const DATE72 = dayOf(N72.meta.date);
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

// M72 beside M69: how many of the browsers' figures read as they did with 0.32.0 (level by the rule).
const again = ['perf', 'bal'].flatMap((p) => ['ff', 'cr'].flatMap((w) => ['off', ...SKIES].flatMap((x) => ['u', 'c'].flatMap((sc) => ['median', 'slowTenth'].map((which) => ({ k: `${p}.${w}.${x}.${sc} ${which}`, ...verdict(`${p}.${w}.${x}.${sc}`, `${p}.${w}9.${x}.${sc}`, which) }))))));
const moved72 = again.filter((x) => x.v !== 'level');
if (N72.meta.blockOrder !== N.meta.blockOrder) problems.push(`M72's blocks are "${N72.meta.blockOrder}", M69's "${N.meta.blockOrder}": the page says the same turns`);
if (N72.meta.invalid) problems.push(`M72 has ${N72.meta.invalid} runs left out: the page says none`);

// ---------------------------------------------------------------- names
const PRODUCT = FACTS.meta.product;
const DESKTOP = 'MUME Cockpit for desktop';
// The owner's terminal client carries the same name (its README: "MUME Cockpit"). The chart's row has the label the
// owner chose (stage 98 goal 5) and a footnote; the prose calls it this.
const TERM = `${PRODUCT} for the terminal`;
// The version the page speaks of (the subtitle and the method): facts-107.json, meta.asOf. The measured build's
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
  panel: '#1a1613', text: '#eadcc3', dim: '#a99a83', gold: '#e9c47c', grid: 'rgba(255,200,130,0.13)', band: 'rgba(231,102,36,0.10)', bandApp: 'rgba(230,194,41,0.10)',
  tt: '#00a888', mudlet: '#338ced', cockpit: '#e76624', app: '#e6c229',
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
  // The desktop app has a colour of its own (the owner, stage 107): a light gold, apart from the other three by its
  // lightness too (validate_palette.js --pairs all: every pair passes for colour-blind readers).
  { id: 'app.off', name: 'MUME Cockpit for desktop¹ · weather off', color: C.app, own: true, series: 'M71' },
  { id: 'app.on', name: 'MUME Cockpit for desktop¹ · weather on²', color: C.app, own: true, series: 'M71' },
  { id: 'ff.off', name: 'Firefox · weather off', cockpit: true },
  { id: 'ff.on', name: 'Firefox · weather on²', cockpit: true },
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
  const id = FILE_ROW[fr.label]?.replace(/^(ff|cr)\./, '$19.');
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
const RUNS_MAIN = runsOf(ROWS.filter((r) => !r.series).map((r) => r.id).filter((id) => !['ck.mm', 'pw.mm'].includes(id) && !FROM72.has(id.split('.')[0])));
const RUNS_71 = runsOf(ROWS.filter((r) => r.series === 'M71').map((r) => r.id));
const RUNS_BR = runsOf(ROWS.filter((r) => r.cockpit).map((r) => r.id));
if (RUNS_BR !== RUNS_MAIN) problems.push(`the browsers have ${RUNS_BR} runs a bar, tt++ and Mudlet ${RUNS_MAIN}: the page says one number`);
const RUNS_70 = runsOf(ROWS.filter((r) => r.series === 'M70').map((r) => r.id));
{ const ids70 = ROWS.filter((r) => r.series === 'M70').map((r) => r.id.split('.')[0]); if (ids70.some((w) => !FROM70.has(w)) || [...FROM70].some((w) => !ids70.includes(w))) problems.push('the rows marked M70 and the keys read from M70 differ'); }
const RUNS_FEW = runsOf(['ck.mm', 'pw.mm', 'pwl.mm', 'ttl.mm', 'mudl.mm', 'tt.gmcp']);
// Replies a run: one number with the weather off, for the terminals and the movers, another under a sky.
for (const [k, want] of [['app.play', 'sendsSky'], ...['app', 'ff', 'cr'].flatMap((w) => [[`${w}.off`, 'sends'], ...SKIES.map((s) => [`${w}.${s}`, 'sendsSky'])]), ...['tt.mm', 'tt.direct', 'tt.gmcp', 'ttl.mm', 'mud.mm', 'mudl.mm', 'ck.mm', 'pw.mm', 'pwl.mm', 'mmc.mm', 'app.mm'].map((id) => [id, 'sends'])])
  for (const p of ['perf', 'bal']) for (const sc of SC) { const s = M(`${p}.${k}.${sc}`).sent; if (s.length !== 1 || s[0] !== F(want)) problems.push(`${p}.${k}.${sc}: ${s} replies a run, the page says ${F(want)}`); }
for (const w of ['ff', 'cr']) for (const st of ['timers', 'stats']) { const s = M(`bal.${w}.${st}.u`).sent; if (s.length !== 1 || s[0] !== F('sends')) problems.push(`bal.${w}.${st}.u: ${s} replies a run, the page says ${F('sends')}`); }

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
    if (row.cockpit || row.own) g.add(`<rect x="${x}" y="${ry + 1}" width="${w}" height="${PITCH - 3}" rx="3" fill="${row.own ? C.bandApp : C.band}"/><rect x="${x}" y="${ry + 1}" width="3" height="${PITCH - 3}" rx="1.5" fill="${row.color}"/>`);
    g.text(x0 + (row.cockpit || row.own ? 4 : 0), ry + 16, row.name, { size: 13, bold: !!(row.cockpit || row.own) });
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
  const range = (keys) => `${rng(lohi(keys.map((k) => M(k).median)))} ms`;
  const notes = [
    `¹ ${DESKTOP} ${F('ver.app')}: the app for Linux, Windows and macOS, measured on Linux; connected directly, as it plays, with its panes and map open. Measured in a series of its own on ${DATE71}, ${NUMW[RUNS_71]} runs a bar, in which powwow and tt++ through MMapper read ${p === 'perf' ? 'the same as in the main series' : `as in the main series, but for powwow's reply to your command: ${f1(M('bal.pwx.mm.c').median)} ms, not ${f1(M('bal.pw.mm.c').median)}`}.`,
    `² Weather on: the weather effects as they are when you first open ${PRODUCT}, under three skies left to move as they do in play (a day, a night, a cloudy day). The bar is the sky with the slowest tenth for that row and bar, named beside its figures. No rain, snow or fog.`,
    `³ ${TERM} ${F('ver.cockpit')}: the client the browser version is modelled on, with its triggers, panes and log, through MMapper, in kitty with its panes idle; the time from your key to the command leaving it is not included. ${Cap(NUMW[RUNS_FEW])} runs a bar.`,
    `⁴ powwow ${F('ver.powwow')} through MMapper: a terminal client like tt++, in kitty, with no definition file and without GMCP (powwow turns it down). ${Cap(NUMW[RUNS_FEW])} runs a bar.`,
    `⁵ MMapper's own client: the client panel built into MMapper ${F('ver.mmapper')}, in its own window with the map beside the text. Measured in a short series of its own on ${DATE}, ${NUMW[RUNS_70]} runs a bar, in which tt++ through MMapper read the same as in the main series.`,
  ];
  if (p === 'perf') notes.push(`Power: every client ran on the laptop's performance power profile. On its default balanced profile the desktop app's typical times are ${range(SC.flatMap((sc) => ['off', 'on'].map((x) => `bal.app.${x}.${sc}`)))}, the browsers' ${range(SC.flatMap((sc) => ['ff', 'cr'].flatMap((w) => ['off', 'on'].map((x) => `bal.${w}.${x}.${sc}`))))}.`);
  else notes.push(`Power: every client ran on the laptop's default balanced power profile.`);
  // The page's CSS numbers the first five notes (figure .fn li:nth-child(n+6) gets a bullet): keep the two in step.
  if (!notes.slice(0, 5).every((n, i) => n.startsWith('¹²³⁴⁵'[i])) || notes.slice(5).some((n) => /^[¹²³⁴⁵⁶⁷⁸⁹]/.test(n))) problems.push('chart notes: the numbered notes are not ¹ to ⁵: change the nth-child of figure .fn');
  notes.push(`Method: one Linux laptop (Wayland, ${F('hz')} Hz), ${DATE}, the browsers ${DATE72}; from the game's text reaching the computer to the client handing its picture with the text to the system; ${RUNS_MAIN} runs a bar (${RUNS_FEW} for rows ³ and ⁴) of ${F('sends')} replies, ${F('sendsSky')} under a sky; on mains. Fastest first; ${PRODUCT}'s own rows highlighted.`);
  return notes;
}
// The terminal clients beside the browser one, in the title and the lead; MMapper's own client (stage 103, M70) is
// named apart where a sentence says what the charts show, since it does not go "through MMapper".
const OTHERS = 'tt++, Mudlet and powwow';
const MMC = "MMapper's own client";
const MAIN_TITLE = `${PRODUCT} for desktop and in the browser, powwow, tt++, Mudlet and ${MMC}: from the game's text to the picture`;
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
const PAGES = [['ff', 'Firefox'], ['cr', 'Chromium']];
const TERMS = [['tt.mm', 'tt++ through MMapper'], ['mud.mm', 'Mudlet through MMapper'], ['tt.direct', 'tt++ connected directly'], ['tt.gmcp', 'tt++ through MMapper, taking GMCP'],
  ['ttl.mm', 'tt++ through MMapper with a load'], ['mudl.mm', 'Mudlet through MMapper with a load'], ['ck.mm', `${TERM} (tt++ + Lua + tmux) through MMapper`],
  ['pw.mm', 'powwow through MMapper'], ['pwl.mm', 'powwow through MMapper with a load'], ['mmc.mm', 'MMapper&#8217;s own client (a series of its own)']];
const APP = [...['off', 'day', 'night', 'cloudy'].map((x) => [`${DESKTOP}: ${SKY_NAME[x]}`, `app.${x}`]), [`${DESKTOP}: as in play, every pane open and fed, the map moving, a cloudy sky`, 'app.play'], [`${DESKTOP} through MMapper: weather off`, 'app.mm']];
/** A row's name, with its runs where they are not the chart's usual number: "(two runs)". */
const rowName = (n, k) => (M(k).runs === RUNS_MAIN ? n : `${n} (${nWord(`m:${k}:runs`, M(k).runs)} runs)`);
function fullTable(p) {
  const rows = [
    ...APP.map(([n, id]) => [n, id]),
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
/** Things that move: text on its own, balanced. */
function moversTable() {
  const rows = [
    ...PAGES.map(([w, n]) => [`${n}: a spell timer pulsing, a group-mate&#8217;s bars sliding`, `bal.${w}.timers.u`]),
    ...PAGES.map(([w, n]) => [`${n}: a kill sliding into the Statistics pane`, `bal.${w}.stats.u`]),
  ];
  return `<div class="scroll" tabindex="0" role="region" aria-label="Table: text while things move, balanced profile">
<table>
<caption>Text on its own while things move, in the browsers, on the balanced power profile</caption>
<thead><tr><th scope="col">Milliseconds; watts</th><th scope="col">Typical</th><th scope="col">Slowest tenth</th><th scope="col">W</th></tr></thead>
<tbody>
${rows.map(([n, k]) => `<tr><th scope="row">${n}</th><td>${cell2(k)}</td></tr>`).join('\n')}
</tbody>
</table>
</div>`;
}

// ---------------------------------------------------------------- prose
// The short answer is built from the verdicts: what it says depends on where the figures fall.
// The desktop app beside powwow, the fastest client of the main series: every state, both kinds of reply, the typical
// reply and the slowest tenth, on the performance profile. The page and About say "as fast as powwow" only while all of
// them are level or ahead by the rule.
const APP_STATES = ['off', ...SKIES, 'play'];
const SCENE_SHORT = { u: 'text on its own', c: 'the reply to your command' };
const perfRows = ROWS.filter((r) => !r.series).map((r) => r.id);
for (const sc of SC) if (!perfRows.every((id) => id === 'pw.mm' || M(`perf.pw.mm.${sc}`).median < M(`perf.${id}.${sc}`).median)) problems.push('the page calls powwow the fastest of the other clients: no longer so');
for (const p of ['perf', 'bal']) for (const x of [...APP_STATES, 'mm']) for (const sc of SC) for (const w of ['median', 'slowTenth']) for (const pw of ['pw', 'pwx']) assume(`the desktop app is as fast as powwow (${p})`, `${p}.app.${x}.${sc}`, `${p}.${pw}.mm.${sc}`, AL, w);
const appRange = (p, states, which = 'median') => rangeOf(`app:${p}:${states.join('+')}:${which}`, states.flatMap((x) => SC.map((sc) => M(`${p}.app.${x}.${sc}`)[which])));
const pwRange = (p, which = 'median') => rangeOf(`pwx:${p}:${which}`, SC.map((sc) => M(`${p}.pwx.mm.${sc}`)[which]));
const appVsPw = (x, sc) => `${typ(`perf.app.${x}.${sc}`)} ms typical and ${p90(`perf.app.${x}.${sc}`)} in the slowest tenth, against powwow&#8217;s ${typ(`perf.pwx.mm.${sc}`)} and ${p90(`perf.pwx.mm.${sc}`)}`;
const BROWSERS = ['ff', 'cr'];
const brKeys = (p) => BROWSERS.flatMap((w) => ['off', ...SKIES].flatMap((x) => SC.map((sc) => `${p}.${w}.${x}.${sc}`)));
const brRange = (p) => rangeOf(`browsers:${p}:median`, brKeys(p).map((k) => M(k).median));
for (const p of ['perf', 'bal']) for (const k of brKeys(p)) assume('the browsers are behind the desktop app', k, `${p}.app.on.${k.slice(-1)}`, ['behind']);
const mudBalLevel = SC.every((sc) => verdict(`bal.mud.mm.${sc}`, `bal.tt.mm.${sc}`).v === 'level');
for (const sc of SC) for (const w of ['median', 'slowTenth']) assume('powwow is faster than tt++ (no tick)', `perf.pw.mm.${sc}`, `perf.tt.mm.${sc}`, ['ahead'], w);
for (const x of ['off', ...SKIES]) for (const sc of SC) for (const t of ['tt', 'mud', 'mmc']) assume(`the desktop app is ahead of ${t}`, `perf.app.${x}.${sc}`, `perf.${t}.mm.${sc}`, t === 'mmc' ? AL : ['ahead']);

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
const says1 = `${DESKTOP}, with its panes and map open, is as fast as powwow, the fastest of the other clients, with the weather off and on. ${PRODUCT} in the browser is slower than either, most of all for the reply to your own command. With a load like that of ${TERM} (${fact('load.triggers')} triggers, ${fact('load.aliases')} aliases, ${fact('load.highlights')} highlights, GMCP handlers and a log of every line), tt++, Mudlet and powwow read the same as bare.`;
for (const w of BROWSERS) if (!(M(`perf.${w}.off.c`).median > M(`perf.${w}.off.u`).median)) problems.push(`chart 1: "${w} is slower, most of all for the reply to your own command": no longer so`);

// MUME Cockpit for the terminal: against bare tt++ taking the same GMCP (its reference in the series) and the desktop app.
const ckLine = `<p><strong>Against ${TERM}.</strong> The client the browser version is modelled on adds Lua and tmux to tt++, with its triggers, panes and log. It shows the text ${typ('perf.ck.mm.u')} ms after the server sends it (${p90('perf.ck.mm.u')} in the slowest tenth): ${versus('it', 'perf.ck.mm.u', 'bare tt++', 'perf.tt.gmcp.u')}, and about ${behindBy('perf.ck.mm.u', 'perf.app.off.u')} ms behind the desktop app. Measured in kitty with its panes idle, ${nWord('m:perf.ck.mm.u:runs', M('perf.ck.mm.u').runs)} runs on each profile; the time from your key to the command leaving it is not included (<a href="#limits">below</a>).</p>`;
for (const sc of SC) for (const w of ['median', 'slowTenth']) assume(`${TERM} is behind bare tt++`, `perf.ck.mm.${sc}`, `perf.tt.gmcp.${sc}`, ['behind'], w);

// What the performance profile gains, balanced minus performance, typical reply, ms.
const gainOf = (k) => M(`bal.${k}`).median - M(`perf.${k}`).median;
if (!BROWSERS.every((w) => gainOf(`${w}.off.u`) > gainOf('tt.mm.u') && gainOf(`${w}.off.u`) > gainOf('app.off.u'))) problems.push('the prose says balanced costs the browser more than the other clients: no longer so');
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
const stillOf = (w) => `bal.${w}9.off.u`; // of the movers' own series
const moveFig = (k) => `${typ(k)} ms (${p90(k)} in the slowest tenth)`;
// The sentences below state these directions in their own words.
assume('Chromium\'s typical reply while a kill slides is its still page\'s', 'bal.cr.stats.u', stillOf('cr'), ['level']);
assume('Chromium\'s slowest tenth while a kill slides is later than its still page\'s', 'bal.cr.stats.u', stillOf('cr'), ['behind'], 'slowTenth');
const movingSection = `<h2 id="moving">In the browser: text while things move</h2>
<p>The desktop app draws the text without waiting for anything else on its page: as in play, with every pane open and fed, the map moving at every reply and a cloudy sky, it showed text on its own in ${typ('perf.app.play.u')} ms (${p90('perf.app.play.u')} in the slowest tenth) and the reply to your command in ${typ('perf.app.play.c')} (${p90('perf.app.play.c')}). A browser works otherwise.</p>
<p>Some things on the page move by themselves: a pulsing spell timer, a group-mate&#8217;s bars sliding in a fight, a new kill sliding into the Statistics pane, the sky. A browser that keeps time with the screen can hold the text back while they move. We timed two such states beside the still page, for text the game sends by itself, on the balanced profile with the weather off, in the main series (<a href="#how">below</a>), whose still page is the one beside them here (on a ${fact('hz')} Hz screen a picture lasts ${aboutFact('refresh')} ms). The sky is in <a href="#weather">the weather</a>.</p>
<p><strong>A spell timer pulsing and a group-mate&#8217;s bars sliding:</strong></p>
<ul>
<li><strong>Firefox:</strong> ${moveFig('bal.ff.timers.u')}, against ${typ(stillOf('ff'))} on a still page: ${laterPics('bal.ff.timers.u', stillOf('ff'))}.</li>
<li><strong>Chromium:</strong> ${moveFig('bal.cr.timers.u')}, against ${typ(stillOf('cr'))} on a still page: ${laterPics('bal.cr.timers.u', stillOf('cr'))}.</li>
</ul>
<p><strong>A kill sliding into the Statistics pane</strong> (the pane shown, and a kill before every reply, far more often than in play):</p>
<ul>
<li><strong>Firefox:</strong> ${moveFig('bal.ff.stats.u')}, against ${typ(stillOf('ff'))} on a still page: ${laterPics('bal.ff.stats.u', stillOf('ff'))}.</li>
<li><strong>Chromium:</strong> ${typ('bal.cr.stats.u')} ms typical, as on a still page (${typ(stillOf('cr'))}), but ${p90('bal.cr.stats.u')} against ${p90(stillOf('cr'))} in the slowest tenth (${stateWords('bal.cr.stats.u', stillOf('cr'), 'slowTenth')}).</li>
</ul>
<p><strong>Why.</strong> Chromium draws a moving thing apart from the page, a new picture on every screen refresh, and each picture waits until the screen has taken the one before. Text that arrives meanwhile waits behind them for a picture of its own. Firefox, while anything moves, puts its pictures together on the screen&#8217;s refresh, so new text waits for the next one; on a still page it does that at once. In ${PRODUCT} the spell timer and the bars move in twenty steps a second in every browser, and in Chromium a kill&#8217;s slide does too: between two steps nothing moves, Chromium has no picture in flight, and the text goes out with the next one. Firefox still waits for the screen while the steps come. This is our reading of how the browsers draw, not something their makers have confirmed.</p>
${moversTable()}`;

const browserLines = [
  `<li><strong>Firefox:</strong> for text the game sends by itself ${typ('perf.ff.off.u')} ms with the weather off and ${skyRange('perf', 'ff', 'u')} under the three skies; for the reply to your own command ${typ('perf.ff.off.c')}, and ${skyRange('perf', 'ff', 'c')} with the weather on. By our reading Firefox waits for the screen&#8217;s next refresh after your key press and while the sky moves.</li>`,
  `<li><strong>Chromium:</strong> ${typ('perf.cr.off.u')} ms with the weather off and ${skyRange('perf', 'cr', 'u')} under the three skies; for the reply to your own command ${typ('perf.cr.off.c')}, and ${skyRange('perf', 'cr', 'c')}.</li>`,
  `<li><strong>On the laptop&#8217;s default balanced power profile</strong> both are later: ${brRange('bal')} ms, over every state we measured on a still page. While spell timers pulse and bars slide in a fight the text can come later still (<a href="#moving">text while things move</a>).</li>`,
];
const otherLines = [
  `<li><strong>powwow through MMapper</strong> is the fastest of the other clients: ${typ('perf.pw.mm.u')} ms for text the game sends by itself and ${typ('perf.pw.mm.c')} for the reply to your command. It has no tick: it draws a reply as soon as it reads it, where tt++ waits for its tick of a hundredth of a second. It took no GMCP, which it turns down.</li>`,
  `<li><strong>MMapper&#8217;s own client</strong>: ${typ('perf.mmc.mm.u')} and ${typ('perf.mmc.mm.c')} ms.</li>`,
  `<li><strong>Mudlet through MMapper</strong>: ${typ('perf.mud.mm.u')} and ${typ('perf.mud.mm.c')} ms${mudBalLevel ? '; on the balanced profile it is level with tt++' : ''}.</li>`,
  `<li><strong>tt++ through MMapper</strong>: ${typ('perf.tt.mm.u')} and ${typ('perf.tt.mm.c')} ms.</li>`,
];
// Firefox: its typed reply under each sky is as with the weather off.
for (const st of SKIES) assume(`Firefox: the reply to your command under ${st} is no later than with the weather off`, `perf.ff.${st}.c`, 'perf.ff.off.c', AL);
assume('Chromium holds the text back while a timer pulses and bars slide', 'bal.cr.timers.u', stillOf('cr'), ['behind']);
const answer = `<section class="answer" aria-label="The short answer">
<p><strong>The desktop app is as fast as powwow, the fastest other client we have measured, with its panes, its map and the weather on.</strong> It shows the game&#8217;s text in ${appRange('perf', ['off', 'on'])} ms typically, powwow in ${pwRange('perf')}. In the browser ${PRODUCT} is slower but still quick, ${brRange('perf')} ms typically: small next to the time your connection to MUME takes (<a href="#own">see your own numbers</a>), and most players will not notice the difference.</p>
<p>So the choice is simple. If you want the fastest client, for instance for fast PK on a fast connection, <a href="#do">get the desktop app</a>. Otherwise play in the browser, as it is: there is nothing to set.</p>
<p><strong>The desktop app beside powwow</strong> (powwow as it read the same night; by our rule, <a href="#how">below</a>, there is no difference in any of these):</p>
<ul>
<li><strong>Weather off:</strong> for text the game sends by itself ${appVsPw('off', 'u')}; for the reply to your own command ${appVsPw('off', 'c')}.</li>
<li><strong>Weather on</strong> (for each kind of reply, the sky with the slowest tenth of the three we measured): ${appVsPw('on', 'u')}; for your command ${appVsPw('on', 'c')}.</li>
<li><strong>As in play</strong> (every pane open and fed, the map moving at every reply, a cloudy sky): ${appVsPw('play', 'u')}; for your command ${appVsPw('play', 'c')}. That last figure of the app&#8217;s is the one that stands out: its runs lay between ${span('m:perf.app.play.c:slowTenth:min', f1(Math.min(...M('perf.app.play.c').slowTenths)))} and ${span('m:perf.app.play.c:slowTenth:max', f1(Math.max(...M('perf.app.play.c').slowTenths)))} ms.</li>
<li><strong>On the laptop&#8217;s default balanced power profile</strong> both are a little later: the app ${appRange('bal', ['off', 'on', 'play'])} ms typically, powwow ${pwRange('bal')}.</li>
</ul>
<p><strong>In the browser:</strong></p>
<ul>
${browserLines.join('\n')}
</ul>
<p><strong>The other clients</strong> (text the game sends by itself, then the reply to your command, typically):</p>
<ul>
${otherLines.join('\n')}
</ul>
${ckLine}
<p class="where">On one Linux laptop, on its performance power profile unless we say otherwise; the time from the game&#8217;s text reaching the computer to the picture with the text, the network left out: <a href="#how">how we measured</a>, <a href="#limits">what we did not measure</a>. The desktop app for Windows and macOS was not timed.</p>
</section>`;

const weatherSection = (() => {
  const off = (w, sc) => `perf.${w}.off.${sc}`, on = (w, sc) => `perf.${w}.on.${sc}`;
  const scene = (w, sc, what) => `${what} (${SKY_NAME[M(on(w, sc)).sky]}) ${typ(on(w, sc))} ms typical against ${typ(off(w, sc))} with the weather off (${stateWords(on(w, sc), off(w, sc))}), ${p90(on(w, sc))} against ${p90(off(w, sc))} in the slowest tenth (${stateWords(on(w, sc), off(w, sc), 'slowTenth')})`;
  // "costs nothing" only where neither scene is later by the rule, in the typical reply or the slowest tenth (r9 F6).
  const free = (w) => SC.every((sc) => ['level', 'ahead'].includes(verdict(on(w, sc), off(w, sc)).v) && ['level', 'ahead'].includes(verdict(on(w, sc), off(w, sc), 'slowTenth').v));
  const item = (w, name) => `<li><strong>${name}:</strong> ${free(w) ? `the weather costs nothing we could measure${w === 'app' ? '; if anything the text comes a little sooner, by our reading because a processor that draws the sky is already awake' : ''}. ${Cap(scene(w, 'u', 'text on its own'))}` : scene(w, 'u', 'text on its own')}; ${scene(w, 'c', 'the reply to your command')}. The processor drew ${watts(on(w, 'u'))} W against ${watts(off(w, 'u'))} W.</li>`;
  // "Turning them off also saves power": every browser, every sky, both kinds of reply, on both profiles.
  for (const p of ['perf', 'bal']) for (const w of BROWSERS) for (const s of SKIES) for (const sc of SC) if (!(meanOf(M(`${p}.${w}.${s}.${sc}`).packageW) - meanOf(M(`${p}.${w}.off.${sc}`).packageW) >= 1)) problems.push(`the page says the weather off saves power: ${p}.${w}.${s}.${sc} draws less than a watt more than the weather off`);
  return `<h2 id="weather">The weather</h2>
<p>The weather effects are on when you first open ${PRODUCT}. We ran three skies, each left to move as it does in play: a day, a night and a cloudy day; no rain, snow or fog. The chart&#8217;s &#8220;weather on&#8221; is, for each row and bar, the sky with the slowest tenth; the tables have each sky. For the desktop app and each browser, that sky against the weather off:</p>
<ul>
${item('app', DESKTOP)}
${item('ff', 'Firefox')}
${item('cr', 'Chromium')}
</ul>
<p>Settings &#8594; Weather turns them off, which also saves power: Weather and Character effects each have a switch.</p>`;
})();

// The power section: balanced against performance, from the series.
const gain = (k) => span(`gain:${k}`, f1(M(`bal.${k}`).median - M(`perf.${k}`).median));
const extraW = (k) => span(`extraW:${k}`, f1(meanOf(M(`perf.${k}`).packageW) - meanOf(M(`bal.${k}`).packageW)));
for (const w of BROWSERS) assume('performance is sooner than balanced', `perf.${w}.off.u`, `bal.${w}.off.u`, ['ahead']);
assume('performance is not later than balanced (tt++)', 'perf.tt.mm.u', 'bal.tt.mm.u', ['ahead', 'level']);
// Chart 2's caption: which clients are later on balanced by the rule (text on its own). tt++'s own figure moves by
// about its spread, so it is named apart where it is level.
const balLater = (id) => verdict(`bal.${id}.u`, `perf.${id}.u`).v === 'behind';
for (const id of ['ff.off', 'cr.off', 'mud.mm', 'mmc.mm']) if (!balLater(id)) problems.push(`chart 2's caption says ${id} is later on balanced: no longer so by the rule`);
const appLater = balLater('app.off');
const says2 = `On balanced the browsers, Mudlet and MMapper&#8217;s own client are later${balLater('tt.mm') ? ', and tt++ too' : `; tt++ moves by ${span('gain:tt.mm.u', `about ${Math.round(gainOf('tt.mm.u')) || 1}`)} ms, within its own spread from run to run`}. The desktop app ${appLater ? `is about ${gain('app.off.u')} ms later` : `moves by ${gain('app.off.u')} ms, less than we call a difference`}, and is still as fast as powwow.`;

// The way in (limits): a typed command from the key to the wire, where the bench could time it, both profiles.
const k2w = (id) => span(`k2w:${id}`, whole(lohi(['perf', 'bal'].flatMap((p) => M(`${p}.${id}.c`).keyToWire))));
{ const ck = ['perf', 'bal'].flatMap((p) => M(`${p}.ck.mm.c`).keyToWire), tt = ['perf', 'bal'].flatMap((p) => M(`${p}.tt.mm.c`).keyToWire); if (!(ck.length && tt.length && Math.min(...ck) > Math.max(...tt))) problems.push('the limits say the way in is longer for MUME Cockpit for the terminal than for tt++: no longer so in every run'); }
// tt++ connected directly reads as through MMapper (the typical reply), which the method says.
const directSame = ['perf', 'bal'].every((p) => SC.every((sc) => verdict(`${p}.tt.direct.${sc}`, `${p}.tt.mm.${sc}`).v === 'level'));
if (N.meta.blockOrder !== 'pbbppbbp') problems.push(`the method says the profiles took turns as performance, balanced, balanced, performance, twice: the blocks are "${N.meta.blockOrder}"`);
if (stricter.length) console.log(`note: level by this build's rule, different by the reducer's (the build's is the stricter): ${stricter.join('; ')}`);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How fast is ${PRODUCT}? Response time for desktop and browser, beside powwow, tt++, Mudlet and ${MMC}</title>
<meta name="description" content="Measured for MUME players: how soon ${PRODUCT} for desktop, and in Firefox and Chromium, shows the game's text, beside ${OTHERS} through MMapper and ${MMC}.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<!-- Built by notes/research/latency/page/build-latency-page.mjs from review/m69-numbers.json, review/m70-numbers.json (MMapper's own client), review/m71-numbers.json (the desktop app), review/m72-numbers.json (the browsers), page/m69-facts.json and page/facts-107.json: change the numbers there, not here. -->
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
<p class="sub">How soon ${PRODUCT} shows the game&#8217;s text, for desktop and in the browser, beside ${OTHERS} through MMapper and MMapper&#8217;s own client. As of ${span('meta:date', FACTS.meta.date)}: the desktop app ${fact('ver.app')}, the browser client ${span('meta:asOf', AS_OF)}.</p>
${DRAFT ? `<p class="draft" role="note"><strong>Draft.</strong> The numbers on this page are a stub, not measurements. Not for sharing.</p>` : ''}
${figure(CHARTS[0], says1)}
${answer}

<h2 id="do">What you can do</h2>
<p>Nothing, if you like: ${PRODUCT} answers quickly in the browser as it is.</p>

<h3 id="desktop">Get the desktop app</h3>
<p>It is the same client in a window of its own, with the same account, profiles and scripts, and it does not wait for a browser to draw. It runs on <a href="windows.html">Windows</a>, <a href="mac.html">Mac</a> and <a href="https://github.com/Khazdul/webcockpit/releases/latest">Linux</a>. We timed it on Linux.</p>

<h3 id="do-profile">On a laptop: the performance power profile</h3>
<p>Set the laptop&#8217;s power profile to performance while you play. It helps a browser most of all: on our laptop Firefox showed text on its own ${gain('ff.off.u')} ms sooner than on balanced, Chromium ${gain('cr.off.u')}, tt++ through MMapper ${gain('tt.mm.u')} and the desktop app ${gain('app.off.u')}. It draws a little more power (<a href="#power">the power profile</a>).</p>
<p><strong>How.</strong> On Linux: <code>powerprofilesctl set performance</code>, or the power menu of your desktop; <code>powerprofilesctl set balanced</code> puts it back. On Windows and macOS the highest-performance power mode is the likely equivalent; we did not measure it. A desktop computer is probably awake already; we did not measure one.</p>

<h3 id="own">See your own numbers</h3>
<p>Type <code>#perf report</code> in ${PRODUCT}. The row <code>cmd -&gt; first reply</code> is the time from a command leaving to the next thing the game sends: your connection and the game&#8217;s own wait together. It is usually many times larger than anything on this page, and a better connection gives you more than any setting here.</p>

${movingSection}

${weatherSection}

<h2 id="power">The power profile</h2>
<p>A laptop&#8217;s power profile decides how quickly its processor wakes up. Our laptop starts on <em>balanced</em>, as many do. Every figure in the short answer is on <em>performance</em> unless it says otherwise; here is the same chart on balanced, on the same scale.</p>
${figure(CHARTS[1], says2)}
<p>What performance costs: while text came, the processor drew ${extraW('app.off.u')} W more for the desktop app, ${extraW('ff.off.u')} W more in Firefox, ${extraW('cr.off.u')} W more in Chromium and ${extraW('tt.mm.u')} W more for tt++ through MMapper (weather off, text on its own). Another laptop may gain less, or nothing.</p>
${fullTable('bal')}

<h2 id="how">How we measured</h2>
<p>A small server on the same laptop stood in for the game and sent each client the same text, again and again. For <em>text on its own</em> it sent a few lines of game text (vitals and a room) by itself; for <em>your command</em> a tool typed a command into the client, and the server answered ${fact('replyDelay')} ms later. The clock starts when the server sends that answer, so no figure holds the link to the game: the wait of ${fact('replyDelay')} ms stands for an ordinary link to MUME, and over a much slower link the reply would come to a page that has had longer to come to rest, somewhere between the two kinds of reply. We timed each reply from the moment the server sent it to the moment the client handed its finished picture, with the new text in it, to the system (the Wayland compositor), which shows it at the screen&#8217;s next refresh. ${fact('sends')} replies a run, ${fact('sendsSky')} under a sky, the first not counted${N.meta.missing > 0 ? `, and a reply for which the rule below found no picture left out (at most ${nWord('meta:missing', N.meta.missing)} in a run)` : ''}; the typical reply is the middle one of a run, and the slowest tenth the time that one reply in ten took longer than. Each figure is the mean of ${nWord('meta:runsMain', RUNS_MAIN)} runs, or of ${nWord('meta:runsFew', RUNS_FEW)} for ${TERM}, powwow, the clients with a load and tt++ taking GMCP. The two power profiles took turns in blocks of runs (performance, balanced, balanced, performance, and the same again), with each client and state once in a block, in shuffled order; those with ${nWord('meta:runsFew', RUNS_FEW)} runs were in every other block. Mains power, the machine at rest, nothing else open. ${metaNum('runs')} runs in all, some of them of browser settings this page no longer covers, ${N.meta.invalid ? `${metaNum('invalid')} of them left out` : 'none left out'}. MMapper&#8217;s own client was measured afterwards, the same evening, in a short series of its own in the same turns, ${nWord('meta:runs70', RUNS_70)} runs a bar, with tt++ through MMapper run again beside it as the check: tt++ read within ${span('m70:tie', f1(TIE70))} ms of the main series in every figure, so the two series stand on one chart. ${span('meta70:runs', `${N70.meta.runs}`)} runs, ${N70.meta.invalid ? `${span('meta70:invalid', `${N70.meta.invalid}`)} of them left out` : 'none left out'}.</p>
<p><strong>The desktop app</strong> came later, and so did its series: ${span('meta71:day', DATE71)}, on the same laptop with the same tools, in the same turns, ${nWord('meta71:runsRow', RUNS_71)} runs of each state. powwow and tt++ through MMapper ran again beside it as the check: their figures read within ${span('m71:tie', f1(TIE71))} ms of the main series, but for one: powwow&#8217;s typical reply to a command on the balanced profile was ${typ('bal.pwx.mm.c')} ms, not ${typ('bal.pw.mm.c')}, more than the millisecond we had allowed. The chart keeps the main series&#8217; figure; where we call the app as fast as powwow, it is so beside powwow of either series. ${span('meta71:runs', `${N71.meta.runs}`)} runs, ${N71.meta.invalid ? `${span('meta71:invalid', `${N71.meta.invalid}`)} of them left out and made again (another program was busy meanwhile, or the bench lost the pictures at midnight)` : 'none left out'}. It was the released app ${fact('ver.app')} with a fresh folder and its default settings, connected straight to the stand-in server by WebSocket, as the browsers were and as it plays. It says itself, in its log, which of its pictures hold new game text, and the clock stops at the first of those. &#8220;As in play&#8221; had every pane open, a new room at every reply so that the map moved, a group-mate&#8217;s vitals twice a second, and a cloudy sky. Through MMapper, as powwow ran, it read ${typ('perf.app.mm.u')} ms for text on its own and ${typ('perf.app.mm.c')} for a command.</p>
<p><strong>The browsers&#8217; rows</strong> are of the same night as the app, ${span('meta72:day', DATE72)}: Firefox and Chromium ran again with the client as it then was, with the main series&#8217; script and turns, ${nWord('meta72:runsRow', RUNS_BR)} runs of each state (${span('meta72:runs', `${N72.meta.runs}`)} runs, none left out). Beside the main series, which ran them with version ${fact('ver.movers')}, ${span('meta72:level', `${again.length - moved72.length}`)} of ${span('meta72:all', `${again.length}`)} figures show no difference we could measure${moved72.length ? `; the others moved by ${span('meta72:moved', rng(lohi(moved72.map((x) => Math.abs(x.diff)))))} ms` : ''}. The things that move were not run again: they are the main series&#8217;.</p>
<p><strong>When and on what.</strong> ${span('meta:day', DATE)}, in one sitting (MMapper&#8217;s own client that evening), and the desktop app and the browsers as said above, on a ${fact('hw.laptop')}, a ${fact('hw.screen')} screen at ${fact('hz')} Hz, Hyprland ${fact('ver.hyprland')}. ${PRODUCT} in the browser was a plain production build of ${span('meta:asOf', AS_OF)} (commit <code>${N72.meta.commit}</code>).</p>
<p>tt++ ${fact('ver.tt')} and powwow ${fact('ver.powwow')} (built from its source, with no definition file) ran in kitty ${fact('ver.kitty')}, and so did ${TERM} ${fact('ver.cockpit')}, started as its own guide says, with its panes idle; Mudlet ${fact('ver.mudlet')} ran with a new profile. All went through MMapper ${fact('ver.mmapper')}, whose window stayed on screen as a small floating window over the client (about a tenth of the screen, its map drawn), as many play; tt++ also connected directly${directSame ? ', and read the same' : ''}. MMapper&#8217;s own client is the client panel built into the same MMapper; for it MMapper&#8217;s window was drawn, with its map beside the text, as MMapper opens it. Mudlet runs as an ${span('name:x11', 'X11')} program; what is timed is the picture its Xwayland hands to the desktop, the same point as for the other clients. ${PRODUCT} ran in Firefox ${fact('ver.firefox')} and Chromium ${fact('ver.chromium')}, each in a new browser profile.</p>
<p><strong>The skies.</strong> With the weather on the page ran with the settings it has when you first open it, and nothing held its sky still: for the day and the night the game&#8217;s clock on the page was set to noon or to an hour before midnight and left to run, and for the cloudy day the stand-in server said that the weather was cloudy. No rain, snow or fog came.</p>
<p><strong>How the setup differs between the clients.</strong> Firefox ran with its drawing settings as installed, from a new profile with a few settings of the test (no first-run pages, a finer page clock) and was driven by a test tool, as Chromium was; every client ran with its protocol log to the system switched on, which is how the pictures are timed. For a browser we do not read the pixels: its picture is found by a rule, the first one handed over that covers the text (in Firefox the whole window, in Chromium the pane with the text) a few milliseconds after the page&#8217;s own mark that the text is in; for the clients in kitty the clock stops at the first picture after the send, for Mudlet at the first picture that holds its text area, and for MMapper&#8217;s own client at the first picture of its window larger than its blinking text cursor. The terminal clients went through MMapper, which talks ${span('name:tls', 'TLS')} to the server; the browser went straight to it by WebSocket. Mudlet ran in an X server of its own inside the desktop (a rootful Xwayland). The chart&#8217;s tt++ and Mudlet took no GMCP; tt++ taking it read the same.</p>
<p><strong>With a load.</strong> tt++, Mudlet and powwow also ran with a load like ${TERM}&#8217;s: as many triggers, aliases and highlights and a log of every line, and for tt++ and Mudlet its GMCP handlers too (powwow turns GMCP down). With the load each read the same as without it, so the chart has their bare rows.</p>
<p><strong>Things that move.</strong> After the chart&#8217;s runs, on the balanced profile with the weather off, we timed text on its own while a spell timer pulsed and a group-mate&#8217;s bars moved three times a second, and while a kill slid into the Statistics pane before every reply: ${nWord('m:bal.ffi.timers.u:runs', M('bal.ffi.timers.u').runs)} runs for each browser and state.</p>
<p><strong>When we call two figures level.</strong> We say that one client is ahead of another only where every run of the one was faster than every run of the other and the two differ by a millisecond or more, and by more than either client&#8217;s own spread from run to run. Otherwise we say there is no difference we could measure.</p>

<h2 id="limits">What we did not measure</h2>
<ul>
<li><strong>Windows and macOS.</strong> The desktop app was timed on Linux only. On Windows and macOS it is the same app, but how fast it hands over its pictures there we do not know.</li>
<li><strong>One machine.</strong> One Linux laptop with a ${fact('hz')} Hz screen. Windows, macOS, other graphics cards, faster screens and desktop computers were not measured, and may differ.</li>
<li><strong>The picture handed over, not the light.</strong> The clock stops when the window&#8217;s picture is handed to the system. The screen then shows it at its next refresh, up to ${fact('refresh')} ms later. So a client&#8217;s time counts as the odds that its picture just misses a refresh and waits for the next one: a few milliseconds are a small chance, and every client we measured has some, as its slowest tenth shows (tt++ ${p90('perf.tt.mm.u')} against a typical ${typ('perf.tt.mm.u')} ms, Mudlet ${p90('perf.mud.mm.u')} against ${typ('perf.mud.mm.u')}, the desktop app ${p90('perf.app.off.u')} against ${typ('perf.app.off.u')}).</li>
<li><strong>No network and no game.</strong> A stand-in on the same laptop answered. Your connection and the game&#8217;s own timing come on top, the same for every client.</li>
<li><strong>MMapper small.</strong> Beside tt++, Mudlet, powwow and ${TERM}, MMapper&#8217;s window was a small floating window with its map; with a larger map window, or a map that moves with every reply, it may cost more.</li>
<li><strong>Only the way in.</strong> The time from your key press, alias or trigger to the command leaving the client is not in any figure. For ${TERM} it is longer than for tt++: ${k2w('ck.mm')} ms through its input pane in our runs, against ${k2w('tt.mm')} for tt++.</li>
<li><strong>One reply at a time, panes at rest.</strong> The replies came one at a time, a few lines each, not in the bursts of a large fight. ${TERM}&#8217;s panes were idle; in a fight they redraw too. ${PRODUCT}, for desktop and in the browser, had no player&#8217;s triggers loaded (tt++, Mudlet and powwow with a load read the same as bare).</li>
<li><strong>Another terminal.</strong> tt++, powwow and ${TERM} ran in kitty; in another terminal they may differ.</li>
<li><strong>The weather.</strong> A day, a night and a cloudy day. Rain, snow, fog and lightning were not in this series, nor were the balloons, which are off unless you turn them on.</li>
<li><strong>Other things that move.</strong> In the browsers we timed a pulsing spell timer with a group-mate&#8217;s bars, and a kill sliding into the Statistics pane, on the balanced profile only and for text on its own only. Nothing else that moves on the page was timed, and the start page not at all.</li>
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
<li><code>review/m69-numbers.json</code>, <code>review/m70-numbers.json</code> (MMapper&#8217;s own client), <code>review/m71-numbers.json</code> (the desktop app) and <code>review/m72-numbers.json</code> (the browsers): every run behind this page; <code>page/m69-facts.json</code>: the same series&#8217; figures for things that move, as its reducer wrote them; <code>page/facts-107.json</code>: the versions and the machine, each with its source.</li>
<li><code>commit-bench.mjs</code>: the measuring tool; <code>series-102-m69.sh</code> (twice), <code>series-103-m70.sh</code> and <code>series-107-m71.sh</code> made the runs, <code>m69-numbers.mjs</code>, <code>m70-numbers.mjs</code> and <code>m71-numbers.mjs</code> reduced them; <code>loaded/</code> holds the loaded profiles of tt++, Mudlet and powwow.</li>
<li><code>page/build-latency-page.mjs</code> builds this page from those files.</li>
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
// The source must hold exactly this text: `--about` prints it. Since stage 107 (the owner, 2026-12-23): two ways to
// play, the desktop app for the fastest client and the browser as it is; no browser setting is named any more.
const KV = (key, text) => `  ${key.padEnd(16)}${text}`;
// The connection clause ("small next to the time your connection to MUME takes") is the owner's judgment, not a
// checked claim (no RTT series; r35 F5).
const appMs = APP_STATES.flatMap((x) => SC.map((sc) => M(`perf.app.${x}.${sc}`).median)), brMs = brKeys('perf').map((k) => M(k).median);
const aboutApp = Math.ceil(Math.max(...appMs)), aboutBr = lohi(brMs).map(Math.round).join(' to ');
const ABOUT = `RESPONSE TIME
If you want the fastest client, for instance for fast PK on a fast connection, use the desktop app. Otherwise play in the browser: it answers quickly too, and most players will not notice the difference, which is small next to the time your connection to MUME takes.
${KV('Desktop', `As fast as powwow, the fastest other client we have measured, with its panes, map and weather on: the game's text is drawn in under ${aboutApp} ms. For Windows, Mac and Linux, from the start page. We timed it on Linux only.`)}
${KV('Browser', `Firefox and Chromium draw it in ${aboutBr} ms, as they are; there is nothing to set.`)}
These are typical times in the performance power mode; on a laptop it helps both, the browser most. The report has every figure and how we measured: latency.html
`;
if (/\bour laptop\b|\bWayland\b|unobserve-count|frame_rate|about:config|instant paint|powerprofilesctl/i.test(ABOUT)) problems.push('About names the laptop or a browser setting');
if (/instant paint|unobserve|frame_rate|about:config/i.test(html)) problems.push('the page names a Firefox setting (the owner, stage 107: none)');

// Nothing dead: every fact of facts-107.json is printed or read by a check.
for (const k of Object.keys(FACTS.facts)) if (!used.has(`fact:${k}`)) problems.push(`facts-107.json has a fact the page does not use: "${k}"`);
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

if (argv.includes('--html')) { process.stdout.write(html); process.exit(0); }
if (argv.includes('--about')) { process.stdout.write(ABOUT); process.exit(0); }
if (!readFileSync(join(root, 'src', 'chrome', 'frames', 'about.tsx'), 'utf8').includes(ABOUT)) problems.push("About's RESPONSE TIME section (src/chrome/frames/about.tsx) is not the text built from the data: see --about");
const shares = CHARTS.map((def) => [def, standaloneSvg(def, 'share', 1140 / 760)]); // drawn (and checked) with --check too
if (!CHECK_ONLY) {
  writeFileSync(join(root, 'public', 'latency.html'), html);
  mkdirSync(join(here, 'out'), { recursive: true });
  for (const [def, svg] of shares) writeFileSync(join(here, 'out', `${def.file}.svg`), svg);
  console.log(`public/latency.html: ${html.length} bytes; ${CHARTS.length} charts as SVG in notes/research/latency/page/out/`);
} else console.log(`--check: nothing written (public/latency.html would be ${html.length} bytes)`);
console.log(`numbers: ${NUMBERS_FILE}, ${NUMBERS70_FILE}, ${NUMBERS71_FILE} and ${NUMBERS72_FILE}${DRAFT ? ' (STUB)' : ''}; ${used.size} keys used; ${(html.match(/data-verdict=/g) ?? []).length} verdicts printed`);
if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exitCode = 1; }
else console.log('claims check: clean (no stray digit, every stated direction carried by the data, no chart text collides, About is the text built from the data)');
