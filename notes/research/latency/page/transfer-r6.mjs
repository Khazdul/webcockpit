#!/usr/bin/env node
// Fills data-93.json from the reviewed numbers (review/r5-numbers.json: review r4's numbers with the Firefox rows
// that have the weather on corrected to rule W, see ADR 0192's addendum of 2026-12-06), and adds stage 95's final
// series M30 (review/r6-numbers.json: the weather on a seeded sky, the version with ADR 0194 against the one
// before; reviewed by r6-method.md). Nothing is retyped:
//   m, weather, compare  are copied (m keeps typ, p90, runs, series, rule, lost, perRun);
//   facts                are the review's facts, flattened to dotted keys ("fps.off.ff", "mm.cost.tt.room.own.p90").
// What the review does not hold stays in OWN below (constants of the method and of the page).
//   node notes/research/latency/page/transfer-r6.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const R = JSON.parse(readFileSync(join(here, '..', 'review', 'r5-numbers.json'), 'utf8'));
const R6 = JSON.parse(readFileSync(join(here, '..', 'review', 'r6-numbers.json'), 'utf8'));

const OWN = {
  refresh: { v: 16.7, what: 'one screen refresh at 60 Hz, ms' },
  hz: { v: 60, what: "the screen's refresh rate, Hz" },
  stillWindow: { v: 200, what: 'Firefox shows a picture at once only when the page has painted nothing for about this long, ms (stage 93, M2 and M4; review r4, F5)' },
  sends: { v: 120, what: 'replies per run; the first is not counted' },
  'busy.browser': { v: 5, what: "a browser's reply was about this much sooner while another program kept one processor core busy, ms (stage 93, M7 against M1-M6; review r4, checked and fine)" },
  'mm.rooms': { v: 30074, what: 'rooms in the map MMapper had loaded (stage 93, M8)' },
  'ver.tt': { v: '2.02.61', what: 'tt++ version (tt++ -V)' },
  // Stage 95 (docs/stages/95-weather-without-the-delay.md), outside r6-numbers.json:
  'sky.fps.still': { v: 3, what: 'pictures a second of a settled clear day (FPS_STILL): the sky the page shows through its own canvases (ADR 0194)' },
  'sky.fps.busy': { v: 60, what: 'pictures a second of the seeded busy sky (a flock always on screen; M21)' },
  'sky.mixed.on': { v: 8, what: 'the seeded mixed sky: seconds with a flock (wx-sky:mixed:8:12, M23)' },
  'sky.mixed.off': { v: 12, what: 'the seeded mixed sky: seconds without one' },
  'sky.real.clearStillPct': { v: 71, what: 'share of a real (unseeded) clear day\'s drawn time that was settled, 10 minutes, headless Firefox (M29e)' },
  'sky.real.night.fps': { v: 12, what: 'pictures a second of a real clear night and of the sky after a sunset, about nine tenths of the time (M29e)' },
  'sky.real.cloudy.fps': { v: 15, what: 'pictures a second of a real cloudy day (M29e)' },
  'sky.real.rain.fps': { v: 30, what: 'pictures a second in real rain (M29e)' },
  'ruleW.ffs.over': { v: 4.5, what: 'with the Firefox setting and the worker\'s canvases showing, rule W reads up to about this much later than the picture with the text (review r6, check M29a: 20.5 by rule W, 16 with the canvases off the pane)' },
  'runs.M30': { v: 0, what: 'runs in the final series of stage 95 (filled below)' },
};

const isValue = (v) => typeof v === 'number' || typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'number'));
const facts = { ...OWN };
function flatten(key, node, what) {
  if (isValue(node)) { facts[key] = { v: node, ...(what ? { what } : {}) }; return; }
  if (Array.isArray(node)) { facts[key] = { v: node, what }; return; } // a list of words (notMeasured)
  const w = node.what ?? what;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'what') continue;
    if (k === 'v') { facts[key] = { v, ...(w ? { what: w } : {}) }; continue; }
    flatten(`${key}.${k}`, v, w);
  }
}
for (const [k, v] of Object.entries(R.facts)) flatten(k, v);

const m = {};
for (const [k, v] of Object.entries(R.m)) m[k] = { typ: v.typ, p90: v.p90, runs: v.runs, series: v.series, rule: v.rule, perRun: v.perRun, ...(v.lost ? { lost: v.lost } : {}), ...(v.note ? { note: v.note } : {}), ...(v.packageW ? { packageW: v.packageW } : {}) };

// ---- stage 95, M30 (r6-numbers.json): the weather on a seeded sky. Keys:
//   <ff|ffs|cr>.<still|mixed|busy>.text.<own|cmd>      this version (ADR 0194: a still sky through the page's canvases)
//   <ff|ffs|cr>.<still|mixed|busy>b.text.<own|cmd>     the version before it (the worker's canvases always)
//   <ff|ffs|cr>.off95.text.<own|cmd>                   the weather off, both versions' runs (the same code then)
//   tt.mm95.text.<own|cmd>                             tt++ in kitty through MMapper in the same series
const B95 = { firefox: 'ff', 'firefox frame_rate 0': 'ffs', chromium: 'cr' };
const SKY = { quiet: 'still', mixed: 'mixed', busy: 'busy' };
const NOTE95 = 'stage 95, M30: a seeded sky, two runs a cell in ABBA order by version (review r6)';
const span2 = (a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
let runs95 = 0;
for (const [k, v] of Object.entries(R6.m)) {
  runs95 += v.n;
  const [client, scene, sky, , build] = k.split('|');
  const sc = scene === 'u' ? 'own' : 'cmd';
  let key;
  if (client === 'tt++ via MMapper') key = `tt.mm95.text.${sc}`;
  else if (sky === 'off') key = `${B95[client]}.off95.text.${sc}`;
  else key = `${B95[client]}.${SKY[sky]}${build === 'main' ? 'b' : ''}.text.${sc}`;
  const row = { typ: v.med, p90: v.p90, runs: v.n, series: 'M30', rule: v.rule === 'W' ? 'W' : v.rule, perRun: [...v.med], packageW: v.W, note: NOTE95 };
  if (m[key]) { const a = m[key]; a.typ = span2(a.typ, row.typ); a.p90 = span2(a.p90, row.p90); a.runs += row.runs; a.perRun.push(...row.perRun); a.packageW = span2(a.packageW, row.packageW); }
  else m[key] = row;
}
facts['runs.M30'] = { ...facts['runs.M30'], v: runs95 };
// Power: what the weather on a sky adds to the weather off, W (the runs' extremes against each other).
for (const b of ['ff', 'ffs', 'cr']) for (const sky of ['still', 'mixed', 'busy']) {
  const on = m[`${b}.${sky}.text.own`].packageW, off = m[`${b}.off95.text.own`].packageW;
  facts[`power95.${b}.${sky}`] = { v: [Math.max(0, +(on[0] - off[1]).toFixed(1)), +(on[1] - off[0]).toFixed(1)], what: `more power with the weather on, ${sky} sky, text on its own, this version (M30), W` };
}
// The comparisons the page may print, by the same rule as the review's (r8final.mjs: the gap between the runs'
// extremes against the spread s; s as there: 0.5 for one browser against itself, 1.2 against a terminal, 2 after a command).
const r1 = (x) => Math.round(x * 10) / 10;
const cmp95 = (a, b, s, note) => {
  const A = m[a], B = m[b];
  if (!A || !B) throw new Error(`no ${!A ? a : b}`);
  const lo = r1(A.typ[0] - B.typ[1]), hi = r1(A.typ[1] - B.typ[0]);
  const mean = (x) => x.reduce((p, c) => p + c, 0) / x.length;
  const v = lo > s ? 'behind' : hi < -s ? 'ahead' : hi > s ? 'maybe-behind' : lo < -s ? 'maybe-ahead' : 'level';
  return { a, b, gap: [lo, hi], meanGap: r1(mean(A.perRun) - mean(B.perRun)), p90Gap: [r1(A.p90[0] - B.p90[1]), r1(A.p90[1] - B.p90[0])], s, verdict: v, note: note ?? NOTE95 };
};
const compare95 = [];
for (const b of ['ff', 'ffs', 'cr']) for (const sc of ['own', 'cmd']) {
  const s = sc === 'own' ? 0.5 : 2, st = sc === 'own' ? 1.2 : 2;
  compare95.push(cmp95(`${b}.off95.text.${sc}`, `tt.mm95.text.${sc}`, st));
  for (const sky of ['still', 'mixed', 'busy']) {
    compare95.push(cmp95(`${b}.${sky}.text.${sc}`, `${b}.off95.text.${sc}`, s), cmp95(`${b}.${sky}b.text.${sc}`, `${b}.off95.text.${sc}`, s));
    compare95.push(cmp95(`${b}.${sky}.text.${sc}`, `tt.mm95.text.${sc}`, st), cmp95(`${b}.${sky}b.text.${sc}`, `tt.mm95.text.${sc}`, st));
    // The versions differ on a still and a mixed sky only: on a busy one both show the worker's canvases.
    if (sky !== 'busy') compare95.push(cmp95(`${b}.${sky}.text.${sc}`, `${b}.${sky}b.text.${sc}`, s));
  }
}
// The setting on the performance profile (stage 93, M10; stage 95, M28 measured it again: 6.0 to 6.2 against 21.2 to 21.7).
compare95.push(cmp95('ffs.perf.text.cmd', 'ff.perf.text.cmd', 2, 'stage 93, M10'));

const file = join(here, 'data-93.json');
const old = JSON.parse(readFileSync(file, 'utf8'));
const out = {
  _readme: [
    'The ONE data file of the latency report (public/latency.html) and its charts. Do not edit the numbers by hand:',
    'they come from the method reviews, notes/research/latency/review/r5-numbers.json and r6-numbers.json, by transfer-r6.mjs beside this file.',
    'Build the page: node notes/research/latency/page/build-latency-page.mjs',
    "m: reply arrived at the machine -> the window's picture with the text handed to the compositor, ms. typ = median,",
    '   p90 = the slowest tenth; each [lowest run, highest run]. Balanced power profile, machine at rest, unless the key says perf.',
    '   Terminals: <tt|mudlet>.<direct|mm|bal|perf>.<text|room>.<own|cmd>  (mm = through MMapper; bal, perf = direct, by power profile).',
    '   MUME Cockpit: <ff|ffs|cr>.<off|clear|rain|blink|stones|nomap|before|bal|perf>.<text|map>.<own|cmd>  (ffs = layout.frame_rate 0).',
    '   Stage 95 (M30, a seeded sky): <ff|ffs|cr>.<still|mixed|busy>[b].text.<own|cmd> (b: the version before ADR 0194), <ff|ffs|cr>.off95, tt.mm95.',
    '   clear and rain are stage 93\'s runs as they fell, before ADR 0194.',
    'weather: <key>@<quiet|mid|moving> -> the sends of both runs pooled by the state of the sky, [median, p90]: W for Firefox (rule W), S3 for Chromium.',
    'rule: S3 = the first picture over the output pane after the text was written; W (Firefox with the weather on) = the first picture of the whole window,',
    '   since the earlier one there is the weather\'s own and does not hold the text (review r5-method.md, F1).',
    "compare: the review's verdict for every pair the page may compare (gap between the runs' extremes against the spread s, once).",
    'facts: every other number or version. meta: the page\'s own words (product name, date, source line).',
  ],
  meta: { ...old.meta, provisional: false, asOf: 'the version after 0.31.6', source: "MUME Cockpit latency study, December 2026, one Linux laptop. Measured by MUME Cockpit's maker. mumecockpit.com/latency.html" },
  facts,
  m,
  weather: R.weather,
  compare: [...R.compare, ...compare95],
};
delete out.meta.version;
delete out.meta.includeChart4;
writeFileSync(file, `${JSON.stringify(out, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]')}\n`);
console.log(`data-93.json: ${Object.keys(m).length} measurements, ${Object.keys(R.weather).length} weather states, ${R.compare.length + compare95.length} comparisons, ${Object.keys(facts).length} facts`);
