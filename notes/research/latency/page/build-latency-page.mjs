#!/usr/bin/env node
// Builds public/latency.html (the latency report, rewritten in stage 97 for the finished cockpit, MUME Cockpit for the
// terminal and the loaded clients added in stage 98, powwow and things that move in stage 99, the movers stage 100
// found; ADR 0189), its charts as standalone SVG files (out/, made into PNG by render-charts.mjs) and About's RESPONSE
// TIME text (stage 100: a few sentences and two rows, Firefox and Chromium; no chart, no platform).
//
//   node notes/research/latency/page/build-latency-page.mjs [--numbers FILE] [--loaded FILE] [--powwow FILE]
//                                                           [--about] [--check] [--final]
//     --about  print About's RESPONSE TIME text and stop (paste it into src/chrome/frames/about.tsx)
//     --check  run every check, write nothing
//     --final  also refuse pending facts and a missing powwow file (the regeneration that is published)
//
// Every figure comes from five files and nowhere else:
//   - the final comparison series (stage 97, M41): review/r8-final-numbers.json (or --numbers FILE), written by
//     ../m41-numbers.mjs. It is read through one function, loadNumbers(), so a change of its shape is one edit;
//   - the loaded-clients series (stage 98, M42): review/r10-m42-numbers.json (or --loaded FILE), written by
//     ../m42-numbers.mjs: MUME Cockpit for the terminal's row, and the verdicts loaded against bare;
//   - the powwow series (stage 99, M54): review/m54-numbers.json (or --powwow FILE), written by
//     ../m54-numbers.mjs --json: powwow's row (bare), its loaded verdict, and that series' tt++ and Firefox as links.
//     Optional until --final: without it the chart has no powwow row and the build says so;
//   - facts-97.json, facts-100.json and facts-101.json beside this file: the few facts from other series (the balloons,
//     the quiet page, things that move, the start page, the load's counts; stage 100's movers; stage 101's vignette gone
//     and endless animations stepped, the start page's sheen and sky clock), each with its source, the versions and the
//     screen. A key may be in one only. A fact still waiting for its series carries "pending" (and v
//     null): the build lists them, and --final refuses them.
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
const FACTS = JSON.parse(readFileSync(join(here, 'facts-97.json'), 'utf8'));
// Stage 100's and 101's facts join stage 97-99's: one table, a key in one file only.
const FACT_FILE = {};
for (const k of Object.keys(FACTS.facts)) FACT_FILE[k] = 'facts-97.json';
for (const file of ['facts-100.json', 'facts-101.json']) for (const [k, f] of Object.entries(JSON.parse(readFileSync(join(here, file), 'utf8')).facts)) {
  if (FACTS.facts[k]) throw new Error(`${file} repeats "${k}" of ${FACT_FILE[k]}`);
  FACTS.facts[k] = f;
  FACT_FILE[k] = file;
}
const NUMBERS_FILE = argOf('--numbers') ?? join(here, '..', 'review', 'r8-final-numbers.json');
const LOADED_FILE = argOf('--loaded') ?? join(here, '..', 'review', 'r10-m42-numbers.json');
const POWWOW_FILE = argOf('--powwow') ?? join(here, '..', 'review', 'm54-numbers.json');
const FINAL = argv.includes('--final');
const CHECK_ONLY = argv.includes('--check');
const problems = [];
/** What still waits for a series or a decision: printed on every build, refused by --final. */
const pending = [];
for (const [k, f] of Object.entries(FACTS.facts)) if (f.pending) pending.push(`fact "${k}" (${f.pending})${f.v === null ? ': no value yet' : `: ${JSON.stringify(f.v)} for now`}`);
const used = new Set();

// ---------------------------------------------------------------- the numbers file (one adapter)
/**
 * Reads the final series' numbers into the one model the page uses. The file's shape (m41-numbers.mjs):
 *   cells[profile]["<client> <where> <u|c>"] = { runs, medians[], slowTenths[], packageW[], clientCpuPct[], median, slowTenth }
 *   chart[profile] = [{ label, u: {median, slowTenth, sky?}, c }]  (checked against our own reduction, not used)
 *   runs = every run, INVALID ones marked
 * profile: performance | balanced; client: firefox0 (layout.frame_rate 0), firefox, chromium, tt++, mudlet;
 * where: off | day | night | cloudy (the pages' skies) or direct | mmapper (the terminals).
 * Returns { meta, cell(profile, client, where, scene) -> Cell | null }, Cell = { runs, medians, slowTenths, packageW,
 * cpu, median, slowTenth } (median, slowTenth: the mean of the runs').
 */
function loadNumbers(file, loadedFile, powwowFile) {
  if (!existsSync(file)) throw new Error(`no numbers file at ${file} (the final series writes it: ../m41-numbers.mjs --json ...)`);
  if (!existsSync(loadedFile)) throw new Error(`no loaded-clients file at ${loadedFile} (../m42-numbers.mjs --json ...)`);
  const J = JSON.parse(readFileSync(file, 'utf8'));
  // M42 (stage 98): its runs join under their own client names, so they never mix with M41's cells. MUME Cockpit for
  // the terminal is 'cockpit'; M42's own Firefox with instant paint and bare tt++ ('firefox0 m42', 'tt++ m42') are the
  // same-series references for its row (the chart's Firefox and tt++ rows stay M41's).
  const L = JSON.parse(readFileSync(loadedFile, 'utf8'));
  const M42_CLIENT = { cockpit: ['cockpit', 'mmapper'], firefox0: ['firefox0 m42', 'off'], 'tt++': ['tt++ m42', 'mmapper'] };
  const loadedRuns = (L.runs ?? []).filter((r) => M42_CLIENT[r.client]).map((r) => ({ ...r, client: M42_CLIENT[r.client][0], route: M42_CLIENT[r.client][1], series: 'M42' }));
  // M54 (stage 99): powwow bare and loaded, with that series' own Firefox with instant paint and bare tt++ as links
  // ('firefox0 m54', 'tt++ m54'), as M42. Optional until --final.
  const P = existsSync(powwowFile) ? JSON.parse(readFileSync(powwowFile, 'utf8')) : null;
  const M54_CLIENT = { powwow: ['powwow', 'mmapper'], 'powwow loaded': ['powwow loaded', 'mmapper'], firefox0: ['firefox0 m54', 'off'], 'tt++': ['tt++ m54', 'mmapper'] };
  const powwowRuns = (P?.runs ?? []).filter((r) => M54_CLIENT[r.client]).map((r) => ({ ...r, file: r.client, client: M54_CLIENT[r.client][0], route: M54_CLIENT[r.client][1], series: 'M54' }));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const fin = (a) => (a ?? []).filter((x) => Number.isFinite(x));
  // The cells from the runs themselves (valid runs, by round), with the reviews' corrections (facts-97.json) applied.
  const runs = [...(J.runs ?? []), ...loadedRuns, ...powwowRuns].map((r) => { const c = (FACTS.corrections ?? []).find((x) => x.run === r.name); return c ? { ...r, median: c.median ?? r.median, slowTenth: c.slowTenth ?? r.slowTenth, corrected: true } : r; });
  for (const c of FACTS.corrections ?? []) if (!runs.some((r) => r.name === c.run)) problems.push(`facts-97.json corrects a run the numbers file does not hold: ${c.run}`);
  const cell = (profile, client, where, scene) => {
    const rs = runs.filter((r) => r.profile === profile && r.client === client && (r.sky ?? r.route) === where && r.scene === scene && !r.invalid?.length && Number.isFinite(r.median)).sort((a, b) => a.round - b.round);
    if (!rs.length) return null;
    const medians = rs.map((r) => r.median), slowTenths = rs.map((r) => r.slowTenth);
    // The file's own cell must agree, unless a run was corrected.
    const x = rs[0].series === 'M42' ? L.cells?.[profile]?.[`${client.replace(/ m42$/, '')} ${scene}`]
      : rs[0].series === 'M54' ? P.cells?.[profile]?.[`${rs[0].file} ${scene}`]
        : J.cells?.[profile]?.[`${client} ${where} ${scene}`];
    if (x && !rs.some((r) => r.corrected) && (x.runs !== rs.length || Math.abs(x.median - mean(medians)) > 0.01)) problems.push(`the numbers file's cell "${profile} ${client} ${where} ${scene}" disagrees with its runs`);
    return { runs: rs.length, medians, slowTenths, packageW: fin(rs.map((r) => r.packageW)), cpu: fin(rs.map((r) => r.clientCpuPct)), median: mean(medians), slowTenth: mean(slowTenths) };
  };
  return {
    meta: { corrected: runs.filter((r) => r.corrected).map((r) => r.name), stub: J.STUB ?? null, series: J.series, made: J.made, build: J.build, blocks: J.blocks ?? [], runs: (J.runs ?? []).length, invalid: runs.filter((r) => r.invalid?.length).length, loadedRuns: (L.runs ?? []).length, powwowRuns: (P?.runs ?? []).length },
    cell,
    fileChart: J.chart ?? null,
    loadedVerdicts: L.verdicts ?? {},
    powwow: P ? { verdicts: P.verdicts ?? {}, notes: P.notes ?? [] } : null,
  };
}
const N = loadNumbers(NUMBERS_FILE, LOADED_FILE, POWWOW_FILE);
// powwow's row (stage 99 goal 6) waits for M54's numbers file.
const PW = N.powwow !== null;
if (!PW) pending.push(`powwow's row: no M54 numbers file at ${POWWOW_FILE} (node notes/research/latency/m54-numbers.mjs --json ${POWWOW_FILE})`);
const DRAFT = N.meta.stub !== null;

// ---------------------------------------------------------------- keys
// A measurement key: "<profile>.<who>.<where>.<scene>", e.g. perf.ffi.off.u, bal.tt.mm.c, perf.cr.on.u.
//   profile perf | bal; who ffi (Firefox, instant paint) | ff (Firefox as installed) | cr (Chromium) | tt (tt++) | mud (Mudlet)
//           | ck (MUME Cockpit for the terminal, M42) | ffi42, tt42 (Firefox with instant paint and bare tt++ in M42)
//           | pw, pwl (powwow bare and loaded, M54) | ffi54, tt54 (Firefox with instant paint and bare tt++ in M54)
//   where   off | day | night | cloudy | on (the slowest of the three skies for that row and scene) | mm | direct
//   scene   u (text on its own) | c (the reply to the player's own command)
const PROFILE = { perf: 'performance', bal: 'balanced' };
const WHO = { ffi: 'firefox0', ff: 'firefox', cr: 'chromium', tt: 'tt++', mud: 'mudlet', ck: 'cockpit', ffi42: 'firefox0 m42', tt42: 'tt++ m42', pw: 'powwow', pwl: 'powwow loaded', ffi54: 'firefox0 m54', tt54: 'tt++ m54' };
const WHERE = { mm: 'mmapper', direct: 'direct', off: 'off', day: 'day', night: 'night', cloudy: 'cloudy' };
const SKIES = ['day', 'night', 'cloudy'];
const SKY_NAME = { day: 'a still day', night: 'a night', cloudy: 'a cloudy day', off: 'weather off' };
const memo = new Map();
/** A measurement by its key; the build stops on a key the numbers do not hold. */
function M(key) {
  used.add(key);
  if (memo.has(key)) return memo.get(key);
  const [p, who, where, scene] = key.split('.');
  if (!PROFILE[p] || !WHO[who] || !(where === 'on' || WHERE[where]) || !['u', 'c'].includes(scene)) throw new Error(`not a measurement key: "${key}"`);
  let m;
  if (where === 'on') {
    // "Calm weather": the slowest of the three calm skies by the slow tenth (review r9 F3: the weather's cost is in the
    // tail, and the median picked between two skies by 0.01 ms).
    let best = null;
    for (const s of SKIES) { const x = N.cell(PROFILE[p], WHO[who], s, scene); if (x && (!best || x.slowTenth > best.slowTenth)) best = { ...x, sky: s }; }
    m = best;
  } else m = N.cell(PROFILE[p], WHO[who], WHERE[where], scene);
  if (!m) throw new Error(`the numbers file has no runs for "${key}"`);
  memo.set(key, m);
  return m;
}
function F(key) {
  const f = FACTS.facts[key];
  if (!f) throw new Error(`no facts file (97, 100, 101) has a fact "${key}"`);
  if (f.v === null) throw new Error(`the fact "${key}" is pending (${f.pending}); the prose must ask has() first`);
  used.add(`fact:${key}`);
  return f.v;
}
/** Whether a fact has its value (a pending one has none yet). */
const has = (key) => FACTS.facts[key] !== undefined && FACTS.facts[key].v !== null;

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
// The version the page speaks of, printed once (the subtitle). AT RELEASE: put the release number in facts-97.json,
// meta.asOf (now "the version after 0.31.6"), and rebuild. The measured build is another thing: m41.date's 'what'.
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
// The owner's chart (stage 97 goal 5): the two desktop clients through MMapper and MUME Cockpit in three browsers,
// weather off and on. "Firefox, instant paint" is Firefox with layout.frame_rate 0 (footnote 1). Stage 98: MUME Cockpit
// for the terminal (M42) as its own row, the only loaded client that differs from its bare row by r9's rule
// (footnote 3); tt++ and Mudlet stay bare (M41), and the caption says that loaded they read the same.
const ROWS = [
  { id: 'tt.mm', name: 'tt++ through MMapper', color: C.tt },
  { id: 'mud.mm', name: 'Mudlet through MMapper', color: C.mudlet },
  { id: 'ck.mm', name: 'MUME Cockpit for the terminal (tt++ + Lua + tmux)³', color: C.tt },
  // Stage 99 goal 6 (M54): powwow, a terminal client like tt++, bare, through MMapper; the same rules as tt++ and
  // Mudlet (bare on the chart only while loaded reads the same; its series linked by bare tt++ and Firefox, footnote 4).
  // tt++'s hue, as the terminal Cockpit's: a fourth hue fails the palette's floors; its name carries it.
  ...(PW ? [{ id: 'pw.mm', name: 'powwow through MMapper⁴', color: C.tt }] : []),
  { id: 'ffi.off', name: 'Firefox, instant paint¹ · weather off', cockpit: true },
  { id: 'ffi.on', name: 'Firefox, instant paint¹ · calm weather²', cockpit: true },
  { id: 'ff.off', name: 'Firefox as installed · weather off', cockpit: true },
  { id: 'ff.on', name: 'Firefox as installed · calm weather²', cockpit: true },
  { id: 'cr.off', name: 'Chromium · weather off', cockpit: true },
  { id: 'cr.on', name: 'Chromium · calm weather²', cockpit: true },
];
/** The rows of a profile, fastest first: by the mean of the two typical times. */
const SKY_SHORT = { day: 'still day', night: 'night', cloudy: 'cloudy' };
/** A calm-weather row names its sky: one name, or two (text on its own / your command). */
const skyTag = (u, c) => (!M(u).sky ? '' : M(u).sky === M(c).sky ? ` (${SKY_SHORT[M(u).sky]})` : ` (${SKY_SHORT[M(u).sky]} / ${SKY_SHORT[M(c).sky]})`);
const rowsFor = (p) => ROWS.map((r) => ({ ...r, color: r.color ?? C.cockpit, u: `${p}.${r.id}.u`, c: `${p}.${r.id}.c` }))

  .map((r) => ({ ...r, order: (M(r.u).median + M(r.c).median) / 2 }))
  .sort((a, b) => a.order - b.order);
const AXIS = niceMax(Math.max(...['perf', 'bal'].flatMap((p) => ROWS.flatMap((r) => [M(`${p}.${r.id}.u`).slowTenth, M(`${p}.${r.id}.c`).slowTenth]))));

// The numbers file's own reduction of the chart must agree with ours (the same rows, the same slowest sky).
if (N.fileChart) for (const [p, profile] of Object.entries(PROFILE)) for (const fr of N.fileChart[profile] ?? []) {
  const id = { 'tt++ through MMapper': 'tt.mm', 'Mudlet through MMapper': 'mud.mm', 'Firefox, instant paint, weather off': 'ffi.off', 'Firefox, instant paint, weather on': 'ffi.on', 'Firefox, weather off': 'ff.off', 'Firefox, weather on': 'ff.on', 'Chromium, weather off': 'cr.off', 'Chromium, weather on': 'cr.on', 'tt++ direct (reference)': 'tt.direct' }[fr.label];
  if (!id) { problems.push(`the numbers file's chart has a row we do not know: "${fr.label}"`); continue; }
  for (const sc of ['u', 'c']) {
    if (!fr[sc] || fr[sc].sky) continue; // the file picks the sky by median; the page by slow tenth (r9 F3)
    if (N.meta.corrected.length && id === 'mud.mm') continue;
    const m = M(`${p}.${id}.${sc}`);
    if (Math.abs(m.median - fr[sc].median) > 0.01 || (fr[sc].sky && fr[sc].sky !== m.sky)) problems.push(`${p}.${id}.${sc}: the numbers file's chart says ${fr[sc].median}${fr[sc].sky ? ` (${fr[sc].sky})` : ''}, our reduction ${f1(m.median)}${m.sky ? ` (${m.sky})` : ''}`);
  }
}

// The chart's tt++ and Mudlet rows are bare: that is only honest while M42's loaded rows read the same as bare.
for (const p of Object.values(PROFILE)) for (const [k, v] of Object.entries(N.loadedVerdicts[p] ?? {})) {
  if (/^cockpit/.test(k)) { if (!v.median || !v.slowTenth) problems.push(`the page says ${TERM} differs from bare tt++, but M42's verdict "${p} ${k}" says level`); continue; }
  if (v.median || v.slowTenth) problems.push(`the caption says loaded tt++ and Mudlet read the same as bare, but M42's verdict "${p} ${k}" differs`);
}
for (const k of ['tt++ loaded vs tt++', 'mudlet loaded vs mudlet m41']) for (const sc of ['u', 'c']) for (const p of Object.values(PROFILE)) if (!N.loadedVerdicts[p]?.[`${k} ${sc}`]) problems.push(`M42 has no verdict "${p} ${k} ${sc}"`);
// powwow's row is bare (M54), as tt++ and Mudlet are: loaded powwow is one line of text (r17), built from M54's
// verdicts. A cell that differs is named in it; one that differs by 2 ms or more, or comes out sooner, or in the slow
// tenth, stops the build (then the loaded row belongs on the chart).
const pwLoadedDiffs = [];
if (PW) for (const [pk, p] of Object.entries(PROFILE)) for (const sc of ['u', 'c']) {
  const v = N.powwow.verdicts[p]?.[`powwow loaded vs powwow ${sc}`];
  if (!v) { problems.push(`M54 has no verdict "${p} powwow loaded vs powwow ${sc}"`); continue; }
  if (v.slowTenth || (v.median && !(v.deltaMedian > 0 && v.deltaMedian < 2))) problems.push(`loaded powwow against bare, ${p} ${sc}: ${v.deltaMedian} / ${v.deltaSlowTenth} ms: more than the one line says; chart the loaded row`);
  else if (v.median) pwLoadedDiffs.push({ pk, sc, d: v.deltaMedian });
}
/** r19 M4: where bare tt++ in M54 moved from M41 by its tick's phase (typical reply only), said in the prose. */
const pwTickWords = () => {
  const out = [];
  for (const [pk, p] of Object.entries(PROFILE)) for (const sc of ['u', 'c']) if (verdict(`${pk}.tt54.mm.${sc}`, `${pk}.tt.mm.${sc}`).v !== 'level')
    out.push(`its typical ${sc === 'u' ? 'text on its own' : 'reply to a command'} on the ${p} profile (${typ(`${pk}.tt54.mm.${sc}`)} against ${typ(`${pk}.tt.mm.${sc}`)}: its tick&#8217;s phase; its slowest tenth was level)`);
  return out.length ? `, except ${out.join(' and ')}` : '';
};
/** "read the same as bare" or "read the same as bare, except about 1 ms later for ... on the balanced profile". */
const pwLoadedWords = () => `read the same as bare${pwLoadedDiffs.map(({ pk, sc, d }, i) => `${i ? ' and' : ', except'} ${span(`loaded:${pk}.pwl.mm.${sc}|${pk}.pw.mm.${sc}:median`, `about ${Math.round(d) || 1} ms later`)} for ${sc === 'c' ? 'the reply to a typed command' : 'text on its own'} on the ${PROFILE[pk]} profile`).join('')}`;
const runsPerRow = () => { const n = new Set(ROWS.flatMap((r) => ['u', 'c'].map((sc) => M(`perf.${r.id}.${sc}`).runs))); return n.size === 1 ? [...n][0] : null; };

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

const fm = (k) => `${f1(M(k).median)} / ${f1(M(k).slowTenth)}`;
const runsN = () => { const n = runsPerRow(); if (!n) problems.push('the rows of the main chart have different numbers of runs: the method note says one number'); return n ?? 0; };
/** The chart's footnotes, as the page and the pictures print them (owner, stage 97 goal 5). */
function chartNotes(p) {
  const balBest = [M('bal.ffi.off.u').median, M('bal.ffi.off.c').median], balTt = [M('bal.tt.mm.u').median, M('bal.tt.mm.c').median];
  const notes = [
    `¹ Instant paint: layout.frame_rate = 0 in Firefox's about:config. Firefox then shows a new picture as soon as it is ready instead of waiting for the screen's next refresh.`,
    `² Calm weather: of three calm skies (a still day, a night, a cloudy day), the one with the slowest tenth for that row and bar, named beside its figures. No rain, snow or birds were measured.`,
    `³ ${TERM}: the client the browser version is modelled on, with its triggers, panes and log, through MMapper. Measured in a second series the same day, in kitty with its panes idle; the time from your key to the command leaving it is not included. In that series bare tt++ read ${fm(`${p}.tt42.mm.u`)} and Firefox with instant paint ${fm(`${p}.ffi42.off.u`)} for text on its own (${fm(`${p}.tt.mm.u`)} and ${fm(`${p}.ffi.off.u`)} on this chart).`,
  ];
  // The two series are joined by bare tt++ (the row's comparator) and Firefox with instant paint (review r12 F2):
  // they must read level across the series, except the one disclosed cell (balanced typed Firefox, "The second series").
  for (const w of ['median', 'slowTenth']) {
    for (const sc of SC) if (verdict(`${p}.tt42.mm.${sc}`, `${p}.tt.mm.${sc}`, w).v !== 'level') problems.push(`bare tt++ in M42 against M41 (${p} ${sc}, ${w}) is no longer level: footnote 3`);
    if (verdict(`${p}.ffi42.off.u`, `${p}.ffi.off.u`, w).v !== 'level') problems.push(`Firefox in M42 against M41 (${p} u, ${w}) is no longer level: footnote 3`);
  }
  if (PW) {
    // The third series is joined to the first as the second is (r12 F2): Firefox (text on its own) must read level;
    // bare tt++ may move by its tick's phase in the typical reply (M54: balanced u, 6.5 against 7.9; r17), which the
    // footnote then says. Anything else stops the build.
    const tickMoves = [];
    for (const w of ['median', 'slowTenth']) {
      for (const sc of SC) if (verdict(`${p}.tt54.mm.${sc}`, `${p}.tt.mm.${sc}`, w).v !== 'level') {
        if (w === 'median' && Math.abs(M(`${p}.tt54.mm.${sc}`).median - M(`${p}.tt.mm.${sc}`).median) < 2) tickMoves.push(sc);
        else problems.push(`bare tt++ in M54 against M41 (${p} ${sc}, ${w}) is not level beyond its tick's phase: footnote 4`);
      }
      if (verdict(`${p}.ffi54.off.u`, `${p}.ffi.off.u`, w).v !== 'level') problems.push(`Firefox in M54 against M41 (${p} u, ${w}) is not level: footnote 4`);
    }
    const tickNote = tickMoves.map((sc) => ` Bare tt++'s typical ${sc === 'u' ? 'text on its own' : 'reply to a command'} read ${f1(M(`${p}.tt54.mm.${sc}`).median)} there against ${f1(M(`${p}.tt.mm.${sc}`).median)} here: its tick's phase; its slowest tenth was level.`).join('');
    notes.push(`⁴ powwow ${F('ver.powwow')} through MMapper: a terminal client like tt++, in kitty, with no definition file; measured in a third series (${F('m54.date')}), without GMCP (powwow refuses it). In that series bare tt++ read ${fm(`${p}.tt54.mm.u`)} and Firefox with instant paint ${fm(`${p}.ffi54.off.u`)} for text on its own (${fm(`${p}.tt.mm.u`)} and ${fm(`${p}.ffi.off.u`)} on this chart).${tickNote}`);
  }
  if (p === 'perf') notes.push(`Power: every client ran on the laptop's performance power profile. On its default balanced profile every client is slower: ${PRODUCT} in the browser at its best ${whole(lohi(balBest), '–')} ms, tt++ through MMapper ${whole(lohi(balTt), '–')} ms.`);
  else notes.push(`Power: every client ran on the laptop's default balanced power profile.`);
  notes.push(`Method: one Linux laptop (Wayland, ${F('hz')} Hz); from the game's text reaching the computer to the client handing its picture with the text to the system; ${runsN()} × ${F('sends')} replies a bar, on mains. Fastest first; ${PRODUCT}'s browser rows highlighted.`);
  return notes;
}
// The terminal clients beside the browser one, in the title and the lead (powwow from stage 99, M54).
const OTHERS = PW ? 'tt++, Mudlet and powwow' : 'tt++ and Mudlet';
const MAIN_TITLE = `${PRODUCT}, ${OTHERS}: from the game's text to the picture`;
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
    return `${r.name.replace(/[¹²³⁴]/g, '')}: text on its own ${f1(u.median)} ms typical, ${f1(u.slowTenth)} slowest tenth${sky(u)}; your command ${f1(c.median)}, ${f1(c.slowTenth)}${sky(c)}`;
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
<ol class="fn">${chartNotes(def.p).map((n) => `<li data-ref="chart:${def.id}:note">${escX(n.replace(/^[¹²³⁴] /, ''))}</li>`).join('')}</ol>
${says ? `<figcaption><b>What this says:</b> ${says}</figcaption>` : ''}
<p class="dl">This chart as a picture to share: <a href="latency/${def.file}.png">PNG</a></p>
</figure>`;

// ---------------------------------------------------------------- tables
const cell2 = (k) => { const m = M(k); return `${span(`m:${k}:median`, rng(lohi(m.medians)))}</td><td>${span(`m:${k}:slowTenth`, rng(lohi(m.slowTenths)))}</td><td>${m.packageW.length ? span(`m:${k}:packageW`, rng(lohi(m.packageW))) : '&#8211;'}`; };
const PAGES = [['ffi', `Firefox, ${INSTANT}`], ['ff', 'Firefox as installed'], ['cr', 'Chromium']];
const TERMS = [['tt.mm', 'tt++ through MMapper'], ['mud.mm', 'Mudlet through MMapper'], ['tt.direct', 'tt++ connected directly'], ['ck.mm', `${TERM} (tt++ + Lua + tmux) through MMapper, the second series`],
  ...(PW ? [['pw.mm', 'powwow through MMapper, the third series'], ['pwl.mm', 'powwow through MMapper with a load, the third series']] : [])];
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
${rows.map(([n, id]) => `<tr><th scope="row">${n}</th><td>${cell2(`${p}.${id}.u`)}</td><td>${cell2(`${p}.${id}.c`)}</td></tr>`).join('\n')}
</tbody>
</table>
</div>`;
}

// ---------------------------------------------------------------- prose
// The short answer is built from the verdicts: what it says depends on where the figures fall.
// ---- the short answer (review r9 F4): against tt++ the typical reply and the slowest tenth, each by the rule.
const vT = (k, which = 'median') => verdict(k, `perf.tt.mm.${k.slice(-1)}`, which).v;
const vM = (k, which = 'median') => verdict(k, `perf.mud.mm.${k.slice(-1)}`, which).v;
const SC = ['u', 'c'];
const ttOK = SC.every((sc) => AL.includes(vT(`perf.ffi.off.${sc}`)));
const anyAhead = SC.some((sc) => vT(`perf.ffi.off.${sc}`) === 'ahead');
const steadier = SC.every((sc) => vT(`perf.ffi.off.${sc}`, 'slowTenth') === 'ahead');
// Release review 2026-12-09 (ADR 0192 addendum): "steadier in the slowest tenth" holds with the weather off and under a
// still day sky; under a night sky (the costliest calm sky) the slowest tenth is level with tt++. The words name the
// condition, each part by its verdicts.
const steadierDay = SC.every((sc) => vT(`perf.ffi.day.${sc}`, 'slowTenth') === 'ahead');
const nightTail = SC.every((sc) => vT(`perf.ffi.night.${sc}`, 'slowTenth') === 'level') ? 'level' : SC.every((sc) => vT(`perf.ffi.night.${sc}`, 'slowTenth') === 'ahead') ? 'ahead' : 'mixed';
if (steadier && nightTail === 'mixed') problems.push('"steadier in the slowest tenth (under a night sky, level)": the night sky is neither level nor ahead in both scenes: rewrite');
const steadierWords = !steadier ? '' : nightTail === 'ahead' && steadierDay ? 'steadier in the slowest tenth' : `with the weather off${steadierDay ? ' or under a still day sky' : ''}, steadier in the slowest tenth${nightTail === 'level' ? ' (under a night sky, level)' : ''}`;
const mudOK = SC.every((sc) => AL.includes(vM(`perf.ffi.off.${sc}`)));
const wxOK = SC.every((sc) => AL.includes(vT(`perf.ffi.on.${sc}`)));
// tt++'s own run-to-run spread (its 10 ms tick), the largest of its two scenes: why 6.2 against 6.7 is "level".
const ttSpread = Math.max(...SC.map((sc) => { const m = M(`perf.tt.mm.${sc}`).medians; return Math.max(...m) - Math.min(...m); }));
const ttSpreadS = span('spread:perf.tt.mm', `about ${Math.round(ttSpread)}`);

// Mudlet (stage 97 M41, review r9 F1: credible, reproduces stage 94 M11). Everything the page says of Mudlet against
// MUME Cockpit is chosen here from the verdicts, so a changed reading changes these words and nothing else.
const perfRows = ROWS.map((r) => r.id);
const mudFastest = SC.every((sc) => perfRows.every((id) => id === 'mud.mm' || M(`perf.mud.mm.${sc}`).median < M(`perf.${id}.${sc}`).median));
const mudBalLevel = SC.every((sc) => verdict(`bal.mud.mm.${sc}`, `bal.tt.mm.${sc}`).v === 'level');
const MUD = {
  head: mudOK ? ' Mudlet too.' : ' Mudlet is faster.',
  line: mudOK ? '' : `<li><strong>Mudlet through MMapper</strong> is ${mudFastest ? 'the fastest client we measured' : 'faster'} on the performance profile: ${typ('perf.mud.mm.u')} ms typical and ${p90('perf.mud.mm.u')} in the slowest tenth for text the game sends by itself, ${typ('perf.mud.mm.c')} and ${p90('perf.mud.mm.c')} for the reply to your command; the same as on ${fact('mudlet.m11.date')} (${fact('mudlet.m11.perf.u')} ms then). Against ${PRODUCT} at its best, ${versus('Mudlet', 'perf.mud.mm.u', PRODUCT, 'perf.ffi.off.u')} for text on its own and ${versus('Mudlet', 'perf.mud.mm.c', PRODUCT, 'perf.ffi.off.c').replace('Mudlet is ', '')} for your command. On the balanced profile Mudlet is ${typ('bal.mud.mm.u')} / ${p90('bal.mud.mm.u')} (typed ${typ('bal.mud.mm.c')})${mudBalLevel ? ', level with tt++' : ''}.</li>`,
};
if (!mudOK) for (const sc of SC) assume('Mudlet is faster than MUME Cockpit at its best', `perf.mud.mm.${sc}`, `perf.ffi.off.${sc}`, ['ahead']);
// powwow (stage 99 M54, r17): the fastest row on both charts. Its words are chosen here, from the verdicts.
const pwFastest = PW && SC.every((sc) => perfRows.every((id) => id === 'pw.mm' || M(`perf.pw.mm.${sc}`).median < M(`perf.${id}.${sc}`).median));
if (PW) for (const sc of SC) for (const w of ['median', 'slowTenth']) {
  assume('powwow is faster than MUME Cockpit at its best', `perf.pw.mm.${sc}`, `perf.ffi.off.${sc}`, ['ahead'], w);
  assume('powwow is faster than tt++ (no tick)', `perf.pw.mm.${sc}`, `perf.tt.mm.${sc}`, ['ahead'], w);
}
const PWL = !PW ? { head: '', line: '' } : {
  head: pwFastest ? ' powwow is the fastest of all.' : ' powwow is faster.',
  line: `<li><strong>powwow through MMapper</strong> is ${pwFastest ? 'the fastest client we measured' : 'faster'}: ${typ('perf.pw.mm.u')} ms typical and ${p90('perf.pw.mm.u')} in the slowest tenth for text the game sends by itself, ${typ('perf.pw.mm.c')} and ${p90('perf.pw.mm.c')} for the reply to your command (on the balanced profile ${typ('bal.pw.mm.u')} / ${p90('bal.pw.mm.u')}). It has no tick: it draws a reply in one write as soon as it reads it, so its time is MMapper&#8217;s hop and kitty&#8217;s paint; tt++ waits for its tick of a hundredth of a second (its fastest replies equal powwow&#8217;s). Against ${PRODUCT} at its best, ${versus('powwow', 'perf.pw.mm.u', PRODUCT, 'perf.ffi.off.u')} for text on its own. It took no GMCP, which it refuses. With a load like ${TERM}&#8217;s it ${pwLoadedWords()}.</li>`,
};

const Cap = (t) => t.replace(/^((?:<[^>]+>)*)([a-z])/, (_, tags, ch) => tags + ch.toUpperCase());
const sceneWords = { u: 'text the game sends by itself', c: 'the reply to your own command' };
/** One scene against tt++: the typical reply and the slowest tenth, each with its verdict. */
const vsTtLine = (k, sc) => {
  const v = verdict(k, `perf.tt.mm.${sc}`).v;
  const med = v === 'level' ? `<span data-ref="cmp:${k}|perf.tt.mm.${sc}:median" data-verdict="level">no difference we could measure</span>` : versus(PRODUCT, k, 'tt++', `perf.tt.mm.${sc}`);
  return `for ${sceneWords[sc]}, ${typ(k)} ms typical against tt++&#8217;s ${typ(`perf.tt.mm.${sc}`)} (${med}), and ${p90(k)} against ${p90(`perf.tt.mm.${sc}`)} ms in the slowest tenth (${versus(PRODUCT, k, 'tt++', `perf.tt.mm.${sc}`, { which: 'slowTenth' }).replace(/in the slowest tenth /, '')})`;
};
const bestLine = (where) => SC.map((sc) => vsTtLine(`perf.ffi.${where}.${sc}`, sc)).join('; ');

// Calm weather for instant paint (r9 F4): the typical reply and the slowest tenth against the weather off.
/**
 * A change from one state to another in words, by the page's rule (review r12 F1): "about 3 ms later" only where
 * verdict() says behind, "no later" where it says ahead (never "sooner": r9 F6), otherwise "unchanged".
 */
const stateWord = (on, off, which = 'median') => {
  const { v, diff } = verdict(on, off, which);
  return v === 'behind' ? `about ${gapWords(diff)} ms later` : v === 'ahead' ? 'no later' : 'unchanged';
};
const stateWords = (on, off, which = 'median') => span(`delta:${on}|${off}:${which}`, stateWord(on, off, which));
const ffiSky = M('perf.ffi.on.u').sky;
const stillFree = SC.every((sc) => verdict(`perf.ffi.day.${sc}`, `perf.ffi.off.${sc}`).v === 'level' && verdict(`perf.ffi.day.${sc}`, `perf.ffi.off.${sc}`, 'slowTenth').v === 'level');
const ttLevelTail = verdict('perf.ffi.on.u', 'perf.tt.mm.u', 'slowTenth').v === 'level';
const wxLine = `<li><strong>With calm weather</strong> (${M('perf.ffi.on.u').sky === M('perf.ffi.on.c').sky ? `${SKY_NAME[ffiSky]}, the costliest of the three calm skies we measured` : 'the costliest of the three calm skies we measured'}): the typical reply is ${stateWords('perf.ffi.on.u', 'perf.ffi.off.u')} for text on its own (${typ('perf.ffi.on.u')} against ${typ('perf.ffi.off.u')} ms) and ${stateWord('perf.ffi.on.c', 'perf.ffi.off.c') === stateWord('perf.ffi.on.u', 'perf.ffi.off.u') ? span(`delta:perf.ffi.on.c|perf.ffi.off.c:median`, '') : `${stateWords('perf.ffi.on.c', 'perf.ffi.off.c')} `}after a typed command (${typ('perf.ffi.on.c')} against ${typ('perf.ffi.off.c')}); the slowest tenth is ${stateWords('perf.ffi.on.u', 'perf.ffi.off.u', 'slowTenth')} (${p90('perf.ffi.on.u')} against ${p90('perf.ffi.off.u')})${ttLevelTail ? `, level with tt++&#8217;s ${p90('perf.tt.mm.u')}` : ''}.${stillFree && ffiSky !== 'day' ? ` A still day costs nothing (${typ('perf.ffi.day.u')} / ${p90('perf.ffi.day.u')}).` : ''}</li>`;

const says1 = `${ttOK ? `${PRODUCT} in Firefox with ${INSTANT} is level with tt++ through MMapper in the typical reply${steadier ? ` and${steadierWords.startsWith('with') ? ',' : ''} ${steadierWords}` : ''}.` : `${PRODUCT} at its best is close to tt++ through MMapper, not level.`}${mudOK ? '' : ` Mudlet through MMapper is ${mudFastest ? 'the fastest of all' : 'faster'}.`}${PW ? ` powwow through MMapper is ${pwFastest ? 'the fastest of all' : 'faster'}: it has no tick.` : ''} Firefox as installed and Chromium are slower, most of all for the reply to your own command. With a load like that of ${TERM} (${fact('load.triggers')} triggers, ${fact('load.aliases')} aliases, ${fact('load.highlights')} highlights, GMCP handlers and a log of every line), tt++ and Mudlet read the same as bare${PW ? `; powwow ${pwLoadedWords()}` : ''}.`;
if (anyAhead) problems.push('says1 says "level with tt++" but a verdict is "ahead": reword');
assume('chart 1: Firefox as installed is slower for the reply to your own command', 'perf.ff.off.c', 'perf.ffi.off.c', ['behind']);
assume('chart 1: Chromium is slower for the reply to your own command', 'perf.cr.off.c', 'perf.ffi.off.c', ['behind']);

// MUME Cockpit for the terminal (stage 98 M42, review r10): against bare tt++ and Firefox with instant paint of the same
// series. r10's wording for the report, the figures and directions from the data.
const ckLine = `<p><strong>Against ${TERM}.</strong> The client the browser version is modelled on adds Lua and tmux to tt++, with its triggers, panes and log. It shows the text ${typ('perf.ck.mm.u')} ms after the server sends it (${p90('perf.ck.mm.u')} in the slowest tenth): ${versus('it', 'perf.ck.mm.u', 'bare tt++', 'perf.tt42.mm.u')}. In the same series ${PRODUCT} in Firefox with ${INSTANT} showed it about ${behindBy('perf.ck.mm.u', 'perf.ffi42.off.u')} ms sooner in the typical reply and about ${behindBy('perf.ck.mm.u', 'perf.ffi42.off.u', 'slowTenth')} ms sooner in the slowest tenth. On the balanced profile it is ${typ('bal.ck.mm.u')} / ${p90('bal.ck.mm.u')}, about ${behindBy('bal.ck.mm.u', 'bal.tt42.mm.u')} ms after bare tt++; there ${assume('balanced: the terminal Cockpit level with Firefox in the same series', 'bal.ck.mm.u', 'bal.ffi42.off.u', ['level']) && ''}its typical reply is level with Firefox with ${INSTANT} in the same series (${typ('bal.ffi42.off.u')}), and its slowest tenth about ${behindBy('bal.ck.mm.u', 'bal.ffi42.off.u', 'slowTenth')} ms later (${p90('bal.ck.mm.u')} against ${p90('bal.ffi42.off.u')}). Measured in kitty with its panes idle; the time from your key to the command leaving it is not included (<a href="#limits">below</a>).</p>`;
for (const sc of SC) for (const w of ['median', 'slowTenth']) assume(`${TERM} is behind bare tt++ (chart footnote, short answer)`, `perf.ck.mm.${sc}`, `perf.tt42.mm.${sc}`, ['behind'], w);

// What the performance profile gains, balanced minus performance, typical reply, ms.
const gainOf = (k) => M(`bal.${k}`).median - M(`perf.${k}`).median;
if (!(gainOf('ffi.off.u') > gainOf('tt.mm.u') && gainOf('ffi.off.u') > gainOf('mud.mm.u'))) problems.push('the prose says balanced costs the browser more than the desktop clients: no longer so');
// Balanced (r9 F4): how far each browser is behind both terminals, text on its own, weather off.
const balGap = (w) => { const ds = ['tt.mm', 'mud.mm'].map((t) => { assume(`balanced: ${w} behind ${t}`, `bal.${w}.off.u`, `bal.${t}.u`, ['behind']); return M(`bal.${w}.off.u`).median - M(`bal.${t}.u`).median; }); return span(`balGap:${w}`, whole(lohi(ds))); };
// ---------------------------------------------------------------- things that move (stage 99 goals 1 and 3)
// Text on its own while a spell timer pulses or a group-mate's bars slide, balanced, median ms [low, high]. Until the
// stepping in every browser (ADR 0198) is built, main's figures (M43b: stepped only under instant paint); then M51's.
const STEP_ALL = F('stepAll.built') === true;
if (STEP_ALL) for (const k of ['m51.ffi.text', 'm51.ff.text', 'm51.cr.text', 'm51.cr.before']) if (!has(k)) problems.push(`stepAll.built is true but "${k}" has no value (M51)`);
const MOVE = STEP_ALL ? { ffi: 'm51.ffi.text', ff: 'm51.ff.text', cr: 'm51.cr.text' } : { ffi: 'ffi.anim.text', ff: 'ff.anim.text', cr: 'chromium.anim.text' };
// M52's slot: the tip for Firefox as installed, only if it passed its series and review (tip.unobserve true).
const TIP = has('tip.unobserve') && F('tip.unobserve') === true;
if (TIP) for (const k of ['m52.night', 'm52.cloudy', 'm52.pulse', 'm52.pulse.session', 'm52.pulse.spread', 'm52.group', 'm52.still', 'm52.gain', 'm52.restW', 'm52.tenth', 'bug.origin', 'bug.power']) if (!has(k)) problems.push(`tip.unobserve is true but "${k}" has no value (M52, r18)`);
/** One end of a [without, with] fact: "20.5". */
const factAt = (k, i) => span(`fact:${k}:${i}`, f1(F(k)[i]));
// Stage 100 M57 (r22 F19): "with instant paint it is not needed" stands on its own series once M57 is in; it must read
// level, else the sentence goes.
const M57 = has('m57.level');
if (M57 && F('m57.level') !== true) problems.push('M57 says unobserve-count 0 changes something on top of instant paint: rewrite "With instant paint it is not needed"');
if (M57) for (const k of ['m57.runs', 'm57.range']) if (!has(k)) problems.push(`m57.level is set but "${k}" has no value (M57)`);
const m57Words = () => !M57 ? '' : `: on top of it the setting changed nothing we could measure, on a still page, with a pulsing spell timer or under a night or cloudy sky (${countWords('m57.runs')} runs a side, at most ${span('fact:m57.range', f1(F('m57.range')))} ms apart)`;
// r18: night and cloudy must read sooner by r9 as stated (the fact's own words), the pulse about 4 on average.
if (TIP) for (const k of ['m52.night', 'm52.cloudy', 'm52.pulse']) if (!(F(k)[0] - F(k)[1] >= 1)) problems.push(`the tip says ${k} is sooner with the setting: ${F(k)}`);
const pairOf = (k) => { const v = F(k); return Array.isArray(v) ? v : [v, v]; };
/** How much later a fact a is than b, ms [low, high]: the widest range the two ranges allow. */
const laterBy = (a, b) => { const [a0, a1] = pairOf(a), [b0, b1] = pairOf(b); return [a0 - b1, a1 - b0]; };
// Instant paint while things move must still read as its still page (the section says "as on a still page").
if (Math.abs(meanOf(pairOf(MOVE.ffi)) - meanOf(pairOf('quiet.still.text'))) >= 1) problems.push(`"as on a still page": ${MOVE.ffi} against quiet.still.text differs by 1 ms or more`);
// A player's unit (stage 99 goal 4): screen pictures on the measured screen (60 Hz: a picture lasts about 17 ms).
const PIC_MS = 1000 / F('hz');
const NUMW = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];
/** ms [low, high] in screen pictures, in words: "about one screen picture", "two to three screen pictures"; null under a quarter. */
function picWords([lo, hi]) {
  const w = (ms) => { const r = ms / PIC_MS; return r < 0.25 ? null : r < 0.42 ? 'a third' : r < 0.75 ? 'half' : NUMW[Math.min(6, Math.max(1, Math.round(r)))]; };
  const frac = (x) => x === 'a third' || x === 'half';
  const one = (x) => (frac(x) ? `about ${x} ${x === 'half' ? 'a' : 'of a'} screen picture` : `about ${x} screen picture${x === 'one' ? '' : 's'}`);
  const a = w(lo), b = w(hi);
  if (!b) return null;
  if (!a) return `up to ${one(b).replace(/^about /, '')}`;
  // r35 F3: a top under one whole picture that rounds to 'one' reads "nearly one" (so that it agrees with "under
  // one screen picture" in About and the short answer).
  if (a === b) return a === 'one' && hi < PIC_MS ? 'nearly one screen picture' : one(a);
  // r19 S1: a range whose top is just over the 'half' edge reads "nearly half".
  const bb = b === 'half' && hi / PIC_MS < 0.5 ? 'nearly half' : b === 'one' && hi < PIC_MS ? 'nearly one' : b;
  return frac(b) ? `${a} to ${bb} a screen picture` : `${a} to ${b} screen picture${b === 'one' ? '' : 's'}`;
}
const pics = (ref, range) => { const s = picWords(range); if (!s) throw new Error(`picWords: ${ref} is under a quarter of a picture: say nothing`); return span(`pics:${ref}`, s); };
// ---- stage 100: the movers found later (goals 1-3). Each item is chosen by its facts (facts-100.json).
/** "about 29" from one end of a [before, after] fact. */
const aboutAt = (k, i) => span(`fact:${k}:${i}`, `about ${Math.round(F(k)[i])}`);
/** A whole number in words ("four"), from a fact. */
const countWords = (k) => span(`fact:${k}`, NUMW[F(k)] ?? `${F(k)}`);
// The Statistics slide-ins (ADR 0200, M55b), in review r23 F7's wording: Chromium faster beyond r9, Gecko level.
const STATS_STEP = F('statsStep.built') === true;
if (STATS_STEP) {
  if (!(F('m55b.cr')[0] - F('m55b.cr')[1] >= 1)) problems.push(`the report says the slide steps bring Chromium's text sooner: m55b.cr ${F('m55b.cr')}`);
  for (const k of ['m55b.ff', 'm55b.ffi']) if (Math.abs(F(k)[1] - F(k)[0]) >= 1) problems.push(`the report says Firefox measured level with the slide steps: ${k} ${F(k)}`);
}
const statsItem = !STATS_STEP ? '' : `<li><strong>The Statistics pane.</strong> In Chromium a reply that arrives while a kill&#8217;s Statistics slide-ins run (a ${fact('slide.ms')} ms window half a second after the death line, with the pane shown) was shown ${aboutAt('m55b.cr', 0)} ms after it came; with the slides moved in twenty steps a second it is ${aboutAt('m55b.cr', 1)} ms (measured on two builds that differ only by this change, ${countWords('m55b.runs')} runs a side; the slowest tenth ${span('fact:m55b.cr.tenth', `${Math.round(F('m55b.cr.tenth')[0])} &#8594; ${Math.round(F('m55b.cr.tenth')[1])}`)} ms, watts level), while Firefox keeps the browser&#8217;s own animation and measured level (${factAt('m55b.ff', 0)} &#8594; ${factAt('m55b.ff', 1)} ms as installed, ${factAt('m55b.ffi', 0)} &#8594; ${factAt('m55b.ffi', 1)} with ${INSTANT}).</li>`;
// The resting and sleeping vignette (stage 101 goal 2, ADR 0202, M60): gone. It superseded ADR 0201's 3 Hz vignette
// (stage 100, M56b), whose item this replaces; facts-100.json's rest.built and m56b.* are history, read by no template.
// r29: against M60's own main (ADR 0201's 3 Hz vignette, 14.4, never released) Firefox resting is level by r9. Release
// review 2026-12-09: the report compares with the released 12 Hz vignette instead (rest.released: M56b main and M56),
// which is sooner by far; sleeping (Firefox) and resting (Chromium) are different, and called sooner.
if (F('vignette.gone') !== true) problems.push('the report says the resting and sleeping vignette is gone: vignette.gone is not true');
if (!(F('m60.ff.sleep')[0] - F('m60.ff.sleep')[1] >= 1)) problems.push(`the report says sleeping brings Firefox's text sooner now: m60.ff.sleep ${F('m60.ff.sleep')}`);
if (!(Math.min(...F('rest.released')) - F('m60.ff.rest')[1] >= 3)) problems.push(`the report says resting brings Firefox's text sooner than the released version: rest.released ${F('rest.released')} against ${F('m60.ff.rest')[1]}`);
if (!(F('m60.cr.rest')[0] - F('m60.cr.rest')[1] >= 1)) problems.push(`the report says resting brings Chromium's text sooner now: m60.cr.rest ${F('m60.cr.rest')}`);
for (const [k, st] of [['m60.ff.rest', 'm60.ff.stand'], ['m60.ff.sleep', 'm60.ff.stand'], ['m60.cr.rest', 'm60.cr.stand']]) if (Math.abs(F(k)[1] - F(st)) >= 1) problems.push(`the report says resting and sleeping now measure as standing: ${k} ${F(k)[1]} against ${st} ${F(st)}`);
const restItem = `<li><strong>A resting or sleeping character.</strong> A faint darkening used to breathe at the edges of the screen while your character rested or slept. It is gone: resting and sleeping now look and measure as standing, in both browsers. In Firefox as installed the typical reply while sleeping came ${span('fact:m60.ff.sleep:gain', `about ${Math.round(F('m60.ff.sleep')[0] - F('m60.ff.sleep')[1])}`)} ms sooner (${factAt('m60.ff.sleep', 0)} &#8594; ${factAt('m60.ff.sleep', 1)} ms), and while resting ${aboutFact('rest.released')} &#8594; ${factAt('m60.ff.rest', 1)} ms (against the released version; two series), against ${fact('m60.ff.stand')} standing; in Chromium resting ${factAt('m60.cr.rest', 0)} &#8594; ${factAt('m60.cr.rest', 1)} ms (measured on two builds that differ only by this change; ${countWords('m60.runs')} runs resting in Firefox, two a side otherwise). With no text coming, the processor drew ${aboutFact('m60.restW')} W less while your character rested, in both browsers, and ${aboutFact('m60.ff.sleepW')} W less while it slept in Firefox. Stun, blood and the heartbeat near death are unchanged.</li>`;
// Fog (M56): it holds the text in Firefox as installed as the night sky does; fewer pictures a second did not help.
if (!(F('m56.ff.fog') - F('m56.ff.stand') >= 1)) problems.push('the report says fog holds the text in Firefox as installed: m56.ff.fog against m56.ff.stand no longer says so');
const fogItem = `<li><strong>Fog</strong> holds the text in Firefox as installed as a night sky does: ${aboutFact('m56.ff.fog')} ms against ${aboutFact('m56.ff.stand')} standing indoors. Fog drawn with fewer pictures a second saved power but no time, and its drift would look different, so it is unchanged.</li>`;
// The Statistics list's scrollbar (M58): a watts cost left as it is, because hiding it costs the text.
const scrollItem = `<li><strong>The Statistics list&#8217;s scrollbar.</strong> With the pane shown and its list longer than the pane, each kill scrolls the list and Firefox&#8217;s overlay scrollbar (on Linux) shows and fades, ${span('fact:m58.fade.ms', `about ${F('m58.fade.ms')}`)} ms of repainting. Hiding it while the list follows new kills saved power (under ${INSTANT} ${factAt('m58.ffi.W', 0)} &#8594; ${factAt('m58.ffi.W', 1)} W while a kill came every ${span('fact:m58.killEvery', 'second or so')}, far more often than in play) but made the text ${fact('m58.cost')} ms later, so it is unchanged.</li>`;
// The six endless animations (stage 101 goal 3, ADR 0203, M61), in review r31's limits ("What the report may claim"):
// Playwright's Firefox 155, each shown alone with the start sky frozen and hidden; the saving beside a running start
// sky not measured; two can show during play and the text was not measured with them; default Firefox #perf +0.6 W.
if (F('endless.built') !== true) problems.push('the report says the six endless animations are stepped: endless.built is not true');
if (!(F('m61.ffi.mainW')[0] > F('m61.ffi.featW')[1])) problems.push(`the report says every one of the six drew less once stepped: m61.ffi.mainW ${F('m61.ffi.mainW')} against m61.ffi.featW ${F('m61.ffi.featW')}`);
const endlessItem = `<li><strong>Six things that moved without end</strong> while shown: the import bar, the account&#8217;s &#8220;working&#8221; mark, the dot that waits for a key to bind, the replay poster&#8217;s ring, a playing Spotlights reel and <code>#perf</code>. Most show only outside play; the key dot (in the Profile window) and <code>#perf</code> can show beside it, and the text was not measured with them. With ${INSTANT} each kept Firefox painting as fast as it could: ${aboutFact('m61.ffi.mainW')} W while shown. They now move in twenty steps a second, as the spell timer does: ${aboutFact('m61.ffi.featW')} W; since then the account&#8217;s mark stands still (it is a still gold dot while it works)${F('demoBar.built') === true ? ', and a seventh, the weather demo&#8217;s progress bar, was put on the same steps' : ''}. In Firefox as installed and in Chromium the saving was small, the poster&#8217;s ring the largest (${factAt('m61.poster.saveW', 0)} W and ${factAt('m61.poster.saveW', 1)} W, one run each); <code>#perf</code>, a diagnostic that is off unless you type it, drew ${fact('m61.ff.perfW')} W more in Firefox as installed. All of these figures are from a Firefox ${fact('ver.pwFirefox')} that our test tool drives (not the Firefox ${fact('ver.firefox')} of the rest of this page) and Chromium, with each one shown alone and the start page&#8217;s sky stopped and hidden; beside a moving start sky the saving was not measured.</li>
`;
const laterSection = `<h3 id="moving-more">Everything else that moves</h3>
<p>We then went through all ${fact('inventory.movers')} things in ${PRODUCT} that move, and measured those that can hold the text in play or keep the processor busy:</p>
<ul>
${statsItem}
${restItem}
${fogItem}
${scrollItem}
${endlessItem}</ul>`;
const movingSection = `<h2 id="moving">Text while things move</h2>
<p>Some things on the page move by themselves: a pulsing spell timer, a group-mate&#8217;s bars sliding in a fight, a new kill sliding into the Statistics pane, the balloons, the sky. A browser that keeps time with the screen can hold the text back while they move. Text the game sends by itself, while a spell timer pulses or a group-mate&#8217;s bars slide (on the balanced profile; on a ${fact('hz')} Hz screen a picture lasts ${aboutFact('refresh')} ms):</p>
<ul>
<li><strong>Firefox with ${INSTANT}:</strong> ${aboutFact(MOVE.ffi)} ms, as on a still page (${aboutFact('quiet.still.text')}).</li>
<li><strong>Firefox as installed:</strong> ${aboutFact(MOVE.ff)} ms, against ${aboutFact('ff.still.text')} on a still page: ${pics(`${MOVE.ff}|ff.still.text`, laterBy(MOVE.ff, 'ff.still.text'))} later.</li>
<li><strong>Chromium:</strong> ${aboutFact(MOVE.cr)} ms, against ${aboutFact('chromium.still.text')} on a still page: ${pics(`${MOVE.cr}|chromium.still.text`, laterBy(MOVE.cr, 'chromium.still.text'))} later.${STEP_ALL ? ` Before the timer and the bars moved in steps in every browser it was ${aboutFact('m51.cr.before')} ms.` : ''}</li>
</ul>
<p><strong>Why.</strong> Chromium draws a moving thing apart from the page, a new picture on every screen refresh, and each picture waits until the screen has taken the one before. Text that arrives meanwhile waits behind them for a picture of its own. Firefox as installed, while anything moves, puts its pictures together on the screen&#8217;s refresh, so new text waits for the next one; on a still page it does that at once. With ${INSTANT} Firefox does not wait for the screen at all.${STEP_ALL ? ` In ${PRODUCT} the spell timer and the bars now move in twenty steps a second in every browser: between two steps nothing moves, Chromium has no picture in flight, and the text goes out with the next one. Firefox as installed still waits for the screen while the steps come.` : ''} This is our reading of the browsers&#8217; own traces, not something their makers have confirmed. The balloons and the sky: <a href="#weather">the weather and the balloons</a>.</p>
${laterSection}`;

const notLine = [
  `<li><strong>Firefox as installed</strong> (no setting changed): for text the game sends by itself ${typ('perf.ff.off.u')} ms against tt++&#8217;s ${typ('perf.tt.mm.u')} (${versus(PRODUCT, 'perf.ff.off.u', 'tt++', 'perf.tt.mm.u')}), but the reply to your own command is about ${behindBy('perf.ff.off.c', 'perf.tt.mm.c')} ms behind tt++ (${typ('perf.ff.off.c')} ms against ${typ('perf.tt.mm.c')}). By our reading Firefox waits for the screen&#8217;s next refresh after your key press; ${INSTANT} takes that wait away.</li>`,
  `<li><strong>Chromium:</strong> for text the game sends by itself ${typ('perf.cr.off.u')} ms (${versus(PRODUCT, 'perf.cr.off.u', 'tt++', 'perf.tt.mm.u')}); the reply to your command is about ${behindBy('perf.cr.off.c', 'perf.tt.mm.c')} ms behind tt++ (${typ('perf.cr.off.c')} ms against ${typ('perf.tt.mm.c')}). While a spell timer pulses or a group-mate&#8217;s bars slide in a fight, Chromium holds the text back: ${STEP_ALL ? '' : 'mostly '}${fact(MOVE.cr)} ms, against ${aboutFact('chromium.still.text')} on a still page (on the balanced profile; <a href="#moving">text while things move</a>). We know no setting for it that we can recommend.</li>`,
  `<li><strong>On the laptop&#8217;s default balanced power profile</strong> every browser is behind tt++ and Mudlet for text on its own: Firefox with ${INSTANT} about ${balGap('ffi')} ms (${typ('bal.ffi.off.u')} against tt++&#8217;s ${typ('bal.tt.mm.u')} and Mudlet&#8217;s ${typ('bal.mud.mm.u')}), Firefox as installed about ${balGap('ff')}, Chromium about ${balGap('cr')}. Those figures are with the weather off. With the weather effects on, as they are by default, and a sky left to change as it does in play, Firefox as installed showed text on its own in ${fact('m67.ff.sky.main')} ms in a later series (${fact('m67.date')}, four runs), against ${fact('m67.ff.sky.rel')} for version ${fact('m67.rel')} in the same series.</li>`,
];

// The largest typical difference between the three browser rows (About's check below fills it in; release review
// 2026-12-09: "a few milliseconds, a fraction of one screen picture" understated it).
let BROWSER_GAP_MAX = null;
function browserGapMax() {
  if (BROWSER_GAP_MAX === null) {
    const W = ['ffi', 'ff', 'cr'], gaps = [];
    for (const p of ['perf', 'bal']) for (const x of ['off', ...SKIES]) for (const sc of SC) for (const a of W) for (const b of W) if (a < b) gaps.push([`${p}.${a}.${x}.${sc}|${p}.${b}.${x}.${sc}`, Math.abs(M(`${p}.${a}.${x}.${sc}`).median - M(`${p}.${b}.${x}.${sc}`).median)]);
    for (const a of W) for (const b of W) if (a < b) gaps.push([`${MOVE[a]}|${MOVE[b]}`, Math.max(...laterBy(MOVE[a], MOVE[b]).map(Math.abs), ...laterBy(MOVE[b], MOVE[a]).map(Math.abs))]);
    for (const [k, d] of gaps) if (!(d < F('refresh'))) problems.push(`About and the short answer say the browsers' typical figures differ by less than one screen picture, but the typical ${k} differ by ${f1(d)} ms`);
    BROWSER_GAP_MAX = Math.round(Math.max(...gaps.map(([, d]) => d)));
    if (!(BROWSER_GAP_MAX < F('refresh'))) problems.push(`"to about ${BROWSER_GAP_MAX}, under one screen picture": the rounded figure is not under a picture (${F('refresh')} ms): rewrite`);
  }
  return BROWSER_GAP_MAX;
}
// The headline (below the things that move: it needs their figures).
const headline = ttOK
  ? `<strong>As fast as tt++${anyAhead ? ', in places faster' : ''}${steadier ? `, and${steadierWords.startsWith('with') ? ',' : ''} ${steadierWords}` : ''}.${MUD.head}${PWL.head}</strong> That takes two things: Firefox with <a href="#instant">${INSTANT}</a> (one setting), and a laptop on its <a href="#power">performance power profile</a>. Without instant paint, in Firefox as installed or in Chromium, it still answers quickly: the typical differences run from a few milliseconds to ${span('gap:browsers:max', `about ${browserGapMax()}`)}, under one screen picture, and small next to the time your connection to MUME takes (<a href="#own">see your own numbers</a>). Most players will not notice them.`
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

// Firefox with instant paint: what it costs in power, from the series (performance, text on its own).
// The same sky on both sides: the slowest sky of instant paint's row, text on its own.
const wxSky = M('perf.ffi.on.u').sky;
const instantW = `${watts('perf.ffi.off.u')} W against ${watts('perf.ff.off.u')} W as installed with the weather off, and ${watts(`perf.ffi.${wxSky}.u`)} W against ${watts(`perf.ff.${wxSky}.u`)} W ${{ day: 'on a still day', night: 'at night', cloudy: 'on a cloudy day' }[wxSky]}`;
for (const [a, b] of [['perf.ffi.off.u', 'perf.ff.off.u'], [`perf.ffi.${wxSky}.u`, `perf.ff.${wxSky}.u`]]) if (meanOf(M(a).packageW) - meanOf(M(b).packageW) > 1.5) problems.push(`the prose says instant paint drew about as much as Firefox as installed: ${a} against ${b} no longer so`);
if (!F('quiet.fixed')) problems.push('facts-97.json says the quiet page is not built: the page has no sentence for that any more (stage 97 had one)');
const quietNote = ` A pulsing spell timer and a group-mate&#8217;s bars in a fight once kept it drawing all the time; they now move in steps (<a href="#quiet">the power profile</a>).`;
// The start page (stage 99 goal 1, M48): its sky moves all the time. Main's figure until the fix (M48b) is built.
const START_FIXED = F('start.fixed') === true;
if (START_FIXED && !has('start.ffi.fixW')) problems.push('start.fixed is true but "start.ffi.fixW" has no value (M48b)');
// Stage 101 on the start page under frame_rate 0: M63 (ADR 0199's addendum: the sky's timer had not engaged with
// high-tier rain or snow; start.ffi.* above were clear and fair skies, r33 F10) and M62 (ADR 0204, the wordmark sheen;
// r32: the floor measured over a window that held the first pass's tail, the long-stay saving only estimated).
if (F('sheen.built') !== true) problems.push('the report says the wordmark sheen is stepped: sheen.built is not true');
if (!(F('m63.ffi.W')[0] - F('m63.ffi.W')[1] >= 3)) problems.push(`the report says the sky's timer now holds under rain and snow: m63.ffi.W ${F('m63.ffi.W')}`);
if (!(F('m63.over') < F('start.ffi.over')[1])) problems.push('the report says rain and snow now cost about what a clear sky does over Firefox as installed: m63.over no longer under start.ffi.over');
const startMore = ` That change had not taken hold under heavy snow (heavy rain has the same cause), where the sky drew ${factAt('m63.ffi.W', 0)} W: it now does, ${span('fact:m63.ffi.W:1', f1(F('m63.ffi.W')[1]))} W (${countWords('m63.runs')} runs a side), close to Firefox as installed under the same sky. The light that sweeps across the ${PRODUCT} name on the start page, once every ${fact('m62.every')} s for ${fact('m62.sweep.s')} s, made Firefox draw ${aboutFact('m62.sweepW')} W while it swept; it now moves in twenty steps a second, and with the sky stopped, as we measured it, the start page draws ${span('fact:m62.floorW', f1(F('m62.floorW')))} W: an estimated ${fact('m62.estW')} W less over a long stay (an estimate, not measured; we measured ${span('fact:m62.gainW', f1(F('m62.gainW')[0] - F('m62.gainW')[1]))} W less over ${fact('m62.window.s')} s that held the end of one sweep).`;
const startNote = START_FIXED
  ? ` On the start page, where the sky moves all the time, under a clear or fair sky it drew ${fact('start.ffi.fixW')} W against ${fact('start.ff.W')} W as installed: ${fact('start.ffi.over')} W more (measured before the change to the sweeping light below, which may account for it; not measured again). Before a change to the sky&#8217;s clock it drew ${fact('start.ffi.W')} W.${startMore}`
  : ` On the start page, where the sky moves all the time, it draws ${fact('start.ffi.W')} W against ${fact('start.ff.W')} W as installed, until you enter the game.`;
// The quiet page (stage 98 M43b, ADR 0197), in review r11's wording for the power section.
const quietPara = `<p id="quiet"><strong>Instant paint and things that move.</strong> With ${INSTANT}, a pulsing spell timer or group-mates&#8217; bars sliding in a fight used to keep Firefox painting as fast as it could: ${fact('quiet.before.W')} W and ${span('fact:quiet.before.cpu', 'about three cores')}. They now move in twenty steps a second: ${fact('quiet.after.W')} W. The text stays at a still page&#8217;s speed (${aboutFact('quiet.still.text')} ms); during a fight it had been ${aboutFact('quiet.group.before.text')} ms, but only because the processor was burning. ${STEP_ALL ? 'Since then they move in the same steps in Firefox as installed and Chromium too, which lets the text through sooner there (<a href="#moving">text while things move</a>).' : 'Firefox as installed and Chromium are unchanged.'} (On the balanced profile.)</p>`;
{ const [a, b] = F('quiet.before.cpu'); if (a < 250 || b > 400) problems.push('"about three cores": quiet.before.cpu no longer says so'); }

const weatherSection = (() => {
  const off = (w, sc) => `perf.${w}.off.${sc}`, on = (w, sc) => `perf.${w}.on.${sc}`;
  const scene = (w, sc, what) => `${what} (${SKY_NAME[M(on(w, sc)).sky]}) ${typ(on(w, sc))} ms typical against ${typ(off(w, sc))} with the weather off (${stateWords(on(w, sc), off(w, sc))}), ${p90(on(w, sc))} against ${p90(off(w, sc))} in the slowest tenth (${stateWords(on(w, sc), off(w, sc), 'slowTenth')})`;
  // "costs nothing" only where neither scene is later by the rule, in the typical reply or the slowest tenth (r9 F6).
  const free = (w) => SC.every((sc) => ['level', 'ahead'].includes(verdict(on(w, sc), off(w, sc)).v) && ['level', 'ahead'].includes(verdict(on(w, sc), off(w, sc), 'slowTenth').v));
  const item = (w, name) => `<li><strong>${name}:</strong> ${free(w) ? `the calm weather costs nothing we could measure. ${Cap(scene(w, 'u', 'text on its own'))}` : scene(w, 'u', 'text on its own')}; ${scene(w, 'c', 'the reply to your command')}. The processor drew ${watts(on(w, 'u'))} W against ${watts(off(w, 'u'))} W.</li>`;
  return `<h2 id="weather">The weather and the balloons</h2>
<p>The weather effects are on when you first open ${PRODUCT}. We ran three calm skies: a still day, a night and a cloudy day, without birds; no rain or snow. The chart&#8217;s &#8220;calm weather&#8221; is, for each row and bar, the sky with the slowest tenth; the tables have each sky. For each browser, the slowest sky against the weather off:</p>
<ul>
${item('ffi', `Firefox with ${INSTANT}`)}
${item('ff', 'Firefox as installed')}
${item('cr', 'Chromium')}
</ul>
<p>Settings &#8594; Weather effects &#8594; Weather effects turns them all off, which also saves power. A sky that moves all the time (birds, rain, snow) was not in this series.</p>
<p><strong>The balloons</strong> are off unless you turn them on (Settings &#8594; Weather effects &#8594; Balloons), and most players leave them off in PvP; they are rare in the sky anyway. While one flies, Firefox with ${INSTANT} still shows text in ${aboutFact('balloons.ffi.text')} ms, but the processor draws ${aboutFact('balloons.ffi.W')} W, against ${aboutFact('balloons.ffi.noneW')} W without one, measured the same day: ${aboutFact('balloons.ffi.extraW')} W more. Firefox as installed and Chromium hold the text for their next picture while a balloon moves: ${aboutFact('balloons.ff.text')} ms in Firefox and ${aboutFact('balloons.cr.text')} in Chromium. (The balloons&#8217; figures come from an earlier series on the balanced profile.)</p>`;
})();

// The power section: balanced against performance, from the series.
const gain = (k) => span(`gain:${k}`, f1(M(`bal.${k}`).median - M(`perf.${k}`).median));
const extraW = (k) => span(`extraW:${k}`, f1(meanOf(M(`perf.${k}`).packageW) - meanOf(M(`bal.${k}`).packageW)));
assume('performance is sooner than balanced (Firefox with instant paint)', 'perf.ffi.off.u', 'bal.ffi.off.u', ['ahead']);
assume('performance is not later than balanced (tt++)', 'perf.tt.mm.u', 'bal.tt.mm.u', ['ahead', 'level']);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How fast is ${PRODUCT}? Response time beside ${OTHERS}</title>
<meta name="description" content="Measured for MUME players: how soon ${PRODUCT} in Firefox and Chromium shows the game's text, beside ${OTHERS} through MMapper; where it is as fast, where it is not, and what you can do.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<!-- Built by notes/research/latency/page/build-latency-page.mjs from review/r8-final-numbers.json, review/r10-m42-numbers.json, ${PW ? 'review/m54-numbers.json, ' : ''}facts-97.json, facts-100.json and facts-101.json: change the numbers there, not here. -->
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
figure .fn li:nth-child(n+${PW ? 5 : 4})::before { content: "\\2022"; top: 0; font-size: 0.9em; }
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
<p class="sub">How soon ${PRODUCT} shows the game&#8217;s text, in Firefox and Chromium, beside ${OTHERS} through MMapper. ${PRODUCT} as of ${span('meta:date', FACTS.meta.date)} (${span('meta:asOf', AS_OF)}).</p>
${DRAFT ? `<p class="draft" role="note"><strong>Draft.</strong> The numbers on this page are a stub, not measurements. Not for sharing.</p>` : ''}
${figure(CHARTS[0], says1)}
${answer}

<h2 id="do">What you can do</h2>
<p>Nothing, if you like: ${PRODUCT} answers quickly in Firefox and in Chromium as they are. If you want every millisecond, for instance in fast PK on a fast connection, the two settings below help: the performance power profile and Firefox&#8217;s ${INSTANT}.</p>

<h3 id="do-profile">On a laptop: the performance power profile</h3>
<p>Set the laptop&#8217;s power profile to performance while you play. It helps every client, a browser most of all: on our laptop Firefox with ${INSTANT} showed text on its own ${gain('ffi.off.u')} ms sooner than on balanced, tt++ through MMapper ${gain('tt.mm.u')} ms. It draws a little more power (<a href="#power">the power profile</a>).</p>
<p><strong>How.</strong> On Linux: <code>powerprofilesctl set performance</code>, or the power menu of your desktop; <code>powerprofilesctl set balanced</code> puts it back. On Windows and macOS the highest-performance power mode is the likely equivalent; we did not measure it. A desktop computer is probably awake already; we did not measure one.</p>

<h3 id="instant">In Firefox: ${INSTANT}</h3>
<p>One setting, <code>layout.frame_rate</code>, tells Firefox how often to draw. As installed, Firefox waits for the screen&#8217;s next refresh before it shows a new picture, and after your own key press that wait shows: the reply to your command took ${typ('perf.ff.off.c')} ms as installed and ${typ('perf.ffi.off.c')} ms with the setting at <code>0</code>, where Firefox shows a picture as soon as it is ready. We call that ${INSTANT}.</p>
<p>It is easy to try and takes a minute to undo. Three things to know first:</p>
<ul>
<li><strong>It applies to every site in that Firefox</strong>, not only to ${PRODUCT}. We have not measured what it does to other pages or to video. A Firefox profile only for playing keeps it away from them (steps below).</li>
<li><strong>It can cost power while something on the page moves</strong>, because Firefox then draws as often as it can. In our series it drew about as much as Firefox as installed while text came: ${instantW}.${quietNote}${startNote}</li>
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

${TIP ? `<h3 id="unobserve">Firefox as installed: a second setting</h3>
<p>If you keep Firefox as installed, a second setting shortens its wait for the screen while a night or cloudy sky or a pulsing spell timer moves: <code>gfx.vsync.compositor.unobserve-count</code> set to <code>0</code>, in <code>about:config</code> as above, then restart Firefox. It must be <code>0</code>: <code>1</code> changes nothing. With <a href="#instant">${INSTANT}</a> it is not needed${m57Words()}.</p>
<ul>
<li><strong>Under a night sky</strong> text on its own came ${factAt('m52.night', 1)} ms after it arrived, against ${factAt('m52.night', 0)} without the setting; <strong>under a cloudy sky</strong> ${factAt('m52.cloudy', 1)} against ${factAt('m52.cloudy', 0)}. Three runs a side; every run with the setting was faster than every run without.</li>
<li><strong>While a spell timer pulses</strong> about ${span('fact:m52.pulse:gain', `${Math.round(F('m52.pulse')[0] - F('m52.pulse')[1])}`)} ms sooner on average (${factAt('m52.pulse', 1)} against ${factAt('m52.pulse', 0)} without the setting), from about ${fact('m52.pulse.session')} ms depending on the session. By our strict rule that is no difference we could measure, because the runs themselves spread by ${fact('m52.pulse.spread')} ms; the means of the blocks and the runs&#8217; ranks agree that it is sooner.</li>
<li><strong>With a group-mate&#8217;s bars sliding</strong> about ${fact('m52.group')} ms sooner, but not certain. <strong>With balloons flying</strong> nothing. <strong>On a still page</strong> ${span('fact:m52.still', `${f1(F('m52.still'))} ms later`)}, no difference we could measure.</li>
<li>The slowest tenth was ${fact('m52.tenth')} ms lower in every moving state but the balloons. At rest the processor drew at most ${fact('m52.restW')} W more.</li>
</ul>
<p>Measured on the balanced profile on our laptop: Linux, Wayland, a ${fact('hz')} Hz screen, Firefox ${fact('ver.firefox')}. On a faster screen the wait it takes away is shorter; Windows and macOS were not measured. It applies to every site in that Firefox; to undo, reset the row and restart. Mozilla added the setting for the touch screens of Firefox OS (bug ${fact('bug.origin')}); an open Mozilla bug (${fact('bug.power')}) proposes lowering it to save power.</p>
` : ''}<h3>Chromium, Chrome and Edge</h3>
<p>We know no setting for Chromium that we can recommend. In an early series (${fact('flag.date')}, an older way of measuring) its flag that lifts the frame limit lowered the typical reply, left the slowest tenth near ${span('fact:flag.tenth', `${Math.round(meanOf(F('flag.tenth')))}`)} ms and doubled the power. Chrome and Edge are built on Chromium; we did not measure them. Chromium answers quickly as it is; if you want every millisecond, use Firefox with ${INSTANT}.</p>

<h3 id="own">See your own numbers</h3>
<p>Type <code>#perf report</code> in ${PRODUCT}. The row <code>cmd -&gt; first reply</code> is the time from a command leaving to the next thing the game sends: your connection and the game&#8217;s own wait together. It is usually many times larger than anything on this page, and a better connection gives you more than any setting here.</p>

${movingSection}

${weatherSection}

<h2 id="power">The power profile</h2>
<p>A laptop&#8217;s power profile decides how quickly its processor wakes up. Our laptop starts on <em>balanced</em>, as many do. Every figure above is on <em>performance</em>; here is the same chart on balanced, on the same scale.</p>
${figure(CHARTS[1], `On balanced every client is later, and the browsers more than tt++ and Mudlet: Firefox with ${INSTANT} is about ${span('balGap2:ffi', whole(lohi(['tt.mm', 'mud.mm'].map((t) => M('bal.ffi.off.u').median - M(`bal.${t}.u`).median))))} ms behind both for text on its own.`)}
<p>What performance costs: while text came, the processor drew ${extraW('ffi.off.u')} W more in Firefox with ${INSTANT}, ${extraW('ff.off.u')} W more as installed, ${extraW('cr.off.u')} W more in Chromium and ${extraW('tt.mm.u')} W more for tt++ through MMapper (weather off, text on its own). Another laptop may gain less, or nothing.</p>
${quietPara}
${fullTable('bal')}

<h2 id="how">How we measured</h2>
<p>A small server on the same laptop stood in for the game and sent each client the same text, again and again. For <em>text on its own</em> it sent a few lines of game text (vitals and a room) by itself; for <em>your command</em> a tool typed a command into the client, and the server answered ${fact('replyDelay')} ms later. We timed each reply from the moment the server sent it to the moment the client handed its finished picture, with the new text in it, to the system (the Wayland compositor), which shows it at the screen&#8217;s next refresh. ${span('meta:sendsPerRun', `${F('sends')}`)} replies a run, the first not counted; the typical reply is the middle one of a run, and the slowest tenth the time that one reply in ten took longer than; each figure on the chart is the mean of ${span('meta:runsPerRow', `${runsN()}`)} runs, one in each round, every client and state shuffled within a round. Mains power, the machine at rest, nothing else open. ${metaNum('runs')} runs in all.</p>
<p><strong>When and on what.</strong> ${fact('m41.date')}, on a ${fact('hw.laptop')}, a ${fact('hw.screen')} screen at ${fact('hz')} Hz, Hyprland ${fact('ver.hyprland')}. The chart&#8217;s series ran on ${fact('m41.date')} on a test build of that day; the still page was read again at the same level on later builds, on the balanced profile only.</p>
<p>tt++ ${fact('ver.tt')} ran in kitty ${fact('ver.kitty')}, Mudlet ${fact('ver.mudlet')} with a new profile, both through MMapper ${fact('ver.mmapper')} with its window hidden, which is its best case; tt++ also connected directly. Mudlet runs as an ${span('name:x11', 'X11')} program; what is timed is the picture its Xwayland hands to the desktop, the same point as for the other clients. ${PRODUCT} ran in Firefox ${fact('ver.firefox')} and Chromium ${fact('ver.chromium')}, each in a new browser profile.</p>
<p><strong>How the setup differs between the clients.</strong> Firefox &#8220;as installed&#8221; means its drawing settings as installed: it ran from a new profile with a few settings of the test (no first-run pages, a finer page clock) and was driven by a test tool, as Chromium was; every client ran with its protocol log to the system switched on, which is how the pictures are timed. For a browser we do not read the pixels: its picture is found by a rule, the first one handed over that covers the text a few milliseconds after the page&#8217;s own mark that the text is in; for the terminal clients the clock stops at the first picture after the send. The terminal clients went through MMapper, which talks ${span('name:tls', 'TLS')} to the server; the browser went straight to it by WebSocket. Mudlet ran in an X server of its own inside the desktop (a rootful Xwayland), and the chart has the faster of its two readings: in the second series, where it also took GMCP, its new profile drew another layout with its default packages and read slower for text on its own (${factAt('mudlet.m42.perf', 0)} / ${factAt('mudlet.m42.perf', 1)} ms on performance, ${factAt('mudlet.m42.bal', 0)} / ${factAt('mudlet.m42.bal', 1)} on balanced).</p>
<p><strong>The second series.</strong> ${TERM} ran the same day in a series of its own, ${span('meta:loadedRuns', `${N.meta.loadedRuns}`)} runs in the same way: started as its own guide says, in kitty, through MMapper, with its panes idle. Beside it ran tt++ and Mudlet, each bare and with a load like its own (as many triggers, aliases, highlights and GMCP handlers, and a log of every line), and Firefox with ${INSTANT} as the link between the two series. Loaded, tt++ and Mudlet read the same as bare, so the chart keeps their bare rows. Bare tt++ and Firefox with ${INSTANT} for text on its own read the same in both series; ${assume('the second series: balanced typed Firefox read sooner', 'bal.ffi42.off.c', 'bal.ffi.off.c', ['ahead']) && ''}Firefox&#8217;s reply to a typed command on the balanced profile read ${span('cmp:bal.ffi42.off.c|bal.ffi.off.c:median', f1(M('bal.ffi.off.c').median - M('bal.ffi42.off.c').median))} ms sooner in the second series (${typ('bal.ffi42.off.c')} against ${typ('bal.ffi.off.c')}).</p>
${PW ? `<p><strong>The third series.</strong> powwow ${fact('ver.powwow')}, built from its source, ran in a series of its own, ${span('meta:powwowRuns', `${N.meta.powwowRuns}`)} runs in the same way: in kitty, through MMapper, bare (no definition file) and with a load like ${TERM}&#8217;s (as many triggers, aliases and highlights, and a log of every line; no GMCP handlers, since powwow turns down MMapper&#8217;s GMCP). Beside it ran bare tt++ and Firefox with ${INSTANT} as the links to the first series: Firefox read the same there as on the chart, and so did bare tt++${pwTickWords()}. Loaded, powwow ${pwLoadedWords()}, so the chart has its bare row. powwow draws a reply in the loop pass that reads it, in one write; we checked that this first picture held the whole reply in every send of bare powwow.</p>
` : ''}<p><strong>Things that move.</strong> The figures for things that move (the spell timer and the bars, the Statistics pane, a resting or sleeping character, fog, the list&#8217;s scrollbar, the six that moved without end, the balloons, the start page) come from shorter series of their own, from ${fact('moving.dates')}, on the same laptop (Linux, Wayland, a ${fact('hz')} Hz screen) with the same Firefox and Chromium (the six that moved without end: a test Firefox ${fact('ver.pwFirefox')}, power only), on the balanced profile (the start page&#8217;s sky clock on both). The text was sent while the thing moved, and each change was measured against the same without it, in turns; a change that went into ${PRODUCT} was measured once more on two builds that differ only by it.</p>
<p><strong>When we call two figures level.</strong> We say that one client is ahead of another only where every run of the one was faster than every run of the other and the two differ by a millisecond or more, and by more than either client&#8217;s own spread from run to run. Otherwise we say there is no difference we could measure.</p>

<h2 id="limits">What we did not measure</h2>
<ul>
<li><strong>One machine.</strong> One Linux laptop with a ${fact('hz')} Hz screen. Windows, macOS, other graphics cards, faster screens and desktop computers were not measured, and may differ.</li>
<li><strong>The picture handed over, not the light.</strong> The clock stops when the window&#8217;s picture is handed to the system. The screen then shows it at its next refresh, up to ${fact('refresh')} ms later. So a client&#8217;s time counts as the odds that its picture just misses a refresh and waits for the next one: a few milliseconds are a small chance, and every client we measured has some, as its slowest tenth shows (tt++ ${p90('perf.tt.mm.u')} against a typical ${typ('perf.tt.mm.u')} ms, Mudlet ${p90('perf.mud.mm.u')} against ${typ('perf.mud.mm.u')}, Firefox with ${INSTANT} ${p90('perf.ffi.off.u')} against ${typ('perf.ffi.off.u')}).</li>
<li><strong>No network and no game.</strong> A stand-in on the same laptop answered. Your connection and the game&#8217;s own timing come on top, the same for every client.</li>
<li><strong>MMapper hidden.</strong> MMapper&#8217;s window was not drawn, which is its best case; nobody plays that way. With its map visible it may cost more.</li>
<li><strong>Only the way in.</strong> The time from your key press, alias or trigger to the command leaving the client is not in any figure. For ${TERM} it is longer than for tt++: ${fact('ck.keyToWire')} ms through its input pane in our runs, against ${fact('tt.keyToWire')} for tt++.</li>
<li><strong>One reply at a time, panes at rest.</strong> The replies came one at a time, not in the bursts of a large fight. ${TERM}&#8217;s panes were idle; in a fight they redraw too. ${PRODUCT} in the browser had no player&#8217;s triggers loaded (tt++ and Mudlet loaded read the same as bare).</li>
${PW ? `<li><strong>Short replies in kitty.</strong> Every terminal row got a reply under a kilobyte, which kitty draws at once; a longer one, such as a long room or a burst of combat, waits a few milliseconds more there (kitty&#8217;s input delay), for powwow, tt++ and ${TERM} alike, but not in a browser or Mudlet.</li>
` : ''}<li><strong>Another terminal.</strong> ${TERM} ran in kitty, like tt++; in another terminal it may differ.</li>
<li><strong>The weather.</strong> A still day, a night and a cloudy day, all without birds; a sky that moves all the time (birds, rain, snow) was not in this series. The balloons, the moving timers and bars, the Statistics pane, a resting or sleeping character, fog, the list&#8217;s scrollbar, the six that moved without end and the start page come from other series, on the balanced profile (the start page&#8217;s sky clock on both).</li>
<li><strong>A faster processor setting than performance</strong> (the processor&#8217;s own governor) was not tried.</li>
<li><strong>What happens inside Firefox</strong> is our reading of the measurements, not something Mozilla has confirmed.</li>
</ul>

<h2 id="tables">All numbers</h2>
<p class="note">Milliseconds from the reply leaving the stand-in server to the picture with the text handed over, and the processor&#8217;s power (watts) while the replies came. A range is the lowest and the highest run. The balanced table is in <a href="#power">the power profile</a>.</p>
${fullTable('perf')}
<details id="check">
<summary>Check it yourself: each run&#8217;s figures and the tools</summary>
<div class="in">
<p>Each run&#8217;s typical and slowest-tenth figure, and the tools, are in the source under <code>notes/research/latency/</code>: <a href="${FACTS.meta.repo}">github.com/Khazdul/webcockpit</a>; the per-reply logs are not published.</p>
<ul>
<li><code>review/r8-final-numbers.json</code>: every run of the series behind this page; <code>review/r10-m42-numbers.json</code>: every run of the second series (${TERM}, the loaded clients);${PW ? ' <code>review/m54-numbers.json</code>: every run of the third series (powwow);' : ''} and <code>page/facts-97.json</code>, <code>page/facts-100.json</code> and <code>page/facts-101.json</code>: the few figures from other series, each with its source.</li>
<li><code>commit-bench.mjs</code>: the measuring tool; <code>series-97-m41.sh</code>, <code>series-98-m42.sh</code>${PW ? ' and <code>series-99-m54.sh</code>' : ''} made the runs, <code>m41-numbers.mjs</code>, <code>m42-numbers.mjs</code>${PW ? ' and <code>m54-numbers.mjs</code>' : ''} reduced them; <code>loaded/</code> holds the loaded profiles of tt++${PW ? ', Mudlet and powwow' : ' and Mudlet'}.</li>
<li><code>page/build-latency-page.mjs</code> builds this page from those ${PW ? 'six' : 'five'} files.</li>
</ul>
</div>
</details>
</main>
<footer class="foot">
<p>${PRODUCT} is an independent client for MUME and is not made or endorsed by MUME. tt++, Mudlet, MMapper, kitty, Firefox and Chromium belong to their makers; we measured them as installed and thank them for their work.</p>
</footer>
</body>
</html>
`;

// "The still page was read again at the same level on later builds, on the balanced profile only" (release review
// 2026-12-09): the later series' still-page figures against M41's balanced cells, within a millisecond.
for (const [k, cellKey] of [['quiet.still.text', 'bal.ffi.off.u'], ['ff.still.text', 'bal.ff.off.u'], ['m60.ff.stand', 'bal.ff.off.u'], ['chromium.still.text', 'bal.cr.off.u']]) if (Math.abs(meanOf(pairOf(k)) - M(cellKey).median) >= 1) problems.push(`"the still page was read again at the same level": ${k} (${pairOf(k)}) against ${cellKey} (${f1(M(cellKey).median)}) differs by 1 ms or more`);
// "The chart has the faster of Mudlet's two readings": M42's bare Mudlet is slower than M41's on both profiles.
for (const [k, p] of [['mudlet.m42.perf', 'perf'], ['mudlet.m42.bal', 'bal']]) if (!(F(k)[0] > M(`${p}.mud.mm.u`).median && F(k)[1] > M(`${p}.mud.mm.u`).slowTenth)) problems.push(`"the faster of Mudlet's two readings": ${k} is not slower than ${p}.mud.mm.u`);

// ---------------------------------------------------------------- About's RESPONSE TIME
// About (src/chrome/frames/about.tsx) is plain text in its own format: a heading, paragraphs and `  key  text` rows.
// The source must hold exactly this text: `--about` prints it. Stage 100 goal 4 (the owner, 2026-12-08): no "our
// laptop", no Linux or other system's name, no unobserve-count (those are the report's); a few sentences, then two
// rows, Firefox and Chromium (the `  key  text` rows of WHAT IS INSIDE: no heading of their own, so the contents rail
// is unchanged), then the report. Stage 101 (the owner's yes, 2026-12-09): the calmer opening, word for word; both
// browsers answer quickly, the differences small next to the connection; instant paint and the performance power mode
// for those who want every millisecond. Release review 2026-12-09 (the owner's yes to each, ADR 0192 addendum): the
// typical differences are under one screen picture (a few milliseconds to about N, from the data), and it is then
// level with tt++ and within about 2 ms of Mudlet (not "on a par": parWords). Not "Firefox is a little faster than Chromium": as installed it is sooner on a still
// page and later for the reply to your own command and while things move (the checks below).
// Per terminal client, level by the rule or within a few ms (at most 3): the build fails beyond that. powwow
// (M54) is not one of them: it is faster than every client (no tick), which the report says.
// Release review 2026-12-09 (ADR 0192 addendum): not "on a par with tt++ and Mudlet" (Mudlet is ahead by the rule): each
// client by its own verdicts: "level with" where every scene is level, else "within about N ms of" (N at most 3).
const PAR = [['tt', 'tt++'], ['mud', 'Mudlet']];
const parWords = PAR.map(([id, name]) => {
  if (SC.every((sc) => verdict(`perf.ffi.off.${sc}`, `perf.${id}.mm.${sc}`).v === 'level')) return `level with ${name}`;
  const d = Math.max(...SC.map((sc) => Math.abs(M(`perf.ffi.off.${sc}`).median - M(`perf.${id}.mm.${sc}`).median)));
  if (d > 3) problems.push(`About says ${PRODUCT} with instant paint is within a few ms of ${name}, but they differ by ${f1(d)} ms`);
  return `within about ${Math.round(d)} ms of ${name}`;
}).join(' and ');
// "The typical differences we measured are under one screen picture (a few milliseconds to about N)": every typical
// figure of Firefox with instant paint, Firefox as installed and Chromium, against each other, on both profiles, weather
// off and under each calm sky, both scenes, and text while a timer pulses or bars slide (MOVE): browserGapMax() above
// checks each and gives N, the largest.
// The Firefox row: as installed, on a still page, text on its own a few milliseconds before Chromium (ahead by the
// rule, under a quarter of a picture, on both profiles); the reply to your own command and text while something moves
// up to a few milliseconds after it (never ahead of Chromium; later on the performance profile and while things move).
for (const p of ['perf', 'bal']) {
  assume(`About: on a still page Firefox as installed shows text on its own before Chromium (${p})`, `${p}.ff.off.u`, `${p}.cr.off.u`, ['ahead']);
  if (picWords(lohi([M(`${p}.cr.off.u`).median - M(`${p}.ff.off.u`).median])) !== null) problems.push(`About says Firefox as installed is a few milliseconds before Chromium on a still page (${p}): more than a quarter of a picture`);
  assume(`About: Firefox as installed is no sooner than Chromium for your command (${p})`, `${p}.ff.off.c`, `${p}.cr.off.c`, ['behind', 'level']);
  assume(`About: Firefox as installed is no sooner than Chromium in calm weather (${p})`, `${p}.ff.on.u`, `${p}.cr.on.u`, ['behind', 'level']);
}
assume('About: Firefox as installed is after Chromium for your command (performance)', 'perf.ff.off.c', 'perf.cr.off.c', ['behind']);
assume('About: Firefox as installed is after Chromium in calm weather (performance)', 'perf.ff.on.u', 'perf.cr.on.u', ['behind']);
if (!(Math.min(...laterBy(MOVE.ff, MOVE.cr)) > 0)) problems.push('About says Firefox as installed is after Chromium while things move: MOVE no longer says so');
// How far after Chromium (r35 F1): every Firefox-as-installed-minus-Chromium gap of the row's claim (your command,
// calm weather for both scenes, on both profiles) and while things move (MOVE), in screen pictures.
const ffAfterCrGaps = [...['perf', 'bal'].flatMap((p) => ['off.c', 'on.u', 'on.c'].map((k) => M(`${p}.ff.${k}`).median - M(`${p}.cr.${k}`).median)), ...laterBy(MOVE.ff, MOVE.cr)];
// Release review 2026-12-09: the largest gap in ms and as a share of a screen picture (not picWords' "up to half":
// the largest is 11.6 ms of 16.7), and the Statistics slide-ins (M55b), where Firefox as installed is further behind.
const ffAfterCrMax = Math.max(...ffAfterCrGaps);
const shareWords = (r) => (r >= 0.45 && r < 0.58 ? 'half' : r >= 0.58 && r < 0.72 ? 'two thirds' : r >= 0.72 && r < 0.8 ? 'three quarters' : null);
if (!shareWords(ffAfterCrMax / PIC_MS)) problems.push(`About: Firefox as installed after Chromium by up to ${f1(ffAfterCrMax)} ms: no word for that share of a picture, rewrite`);
const ffAfterCr = `up to about ${Math.round(ffAfterCrMax)} ms (${shareWords(ffAfterCrMax / PIC_MS)} of a screen picture)`;
if (!(F('m55b.ff')[1] - F('m55b.cr')[1] > ffAfterCrMax)) problems.push(`About says Firefox as installed is further after Chromium while a kill slides into the Statistics pane: m55b.ff ${F('m55b.ff')[1]} against m55b.cr ${F('m55b.cr')[1]}`);
if (!(Math.max(...ffAfterCrGaps) < PIC_MS)) problems.push(`About: Firefox as installed after Chromium by ${f1(Math.max(...ffAfterCrGaps))} ms, a picture or more: rewrite`);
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
${KV('Firefox', `As installed, Firefox shows text the game sends by itself on a still page a few milliseconds before Chromium; the reply to your own command, and text while something on the page moves, come ${ffAfterCr} after Chromium, and more while a kill slides into the Statistics pane. Instant paint makes Firefox show each new picture as soon as it is ready instead of waiting for the screen's next refresh: type about:config in the address bar, accept the warning, search for layout.frame_rate and set it to 0, then restart Firefox. It applies to every site in that Firefox; set it back to -1 to undo.`)}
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
console.log(`numbers: ${NUMBERS_FILE}${DRAFT ? ' (STUB)' : ''}; ${used.size} keys used; ${(html.match(/data-verdict=/g) ?? []).length} verdicts printed`);
if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exitCode = 1; }
else console.log('claims check: clean (no stray digit, every stated direction carried by the data, no chart text collides, About is the text built from the data)');
