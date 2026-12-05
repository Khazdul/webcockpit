#!/usr/bin/env node
// Fills data-93.json from the reviewed numbers (review/r5-numbers.json: review r4's numbers with the Firefox rows
// that have the weather on corrected to rule W, see ADR 0192's addendum of 2026-12-06). Nothing is retyped:
//   m, weather, compare  are copied (m keeps typ, p90, runs, series, rule, lost, perRun);
//   facts                are the review's facts, flattened to dotted keys ("fps.off.ff", "mm.cost.tt.room.own.p90").
// What the review does not hold stays in OWN below (constants of the method and of the page).
//   node notes/research/latency/page/transfer-r5.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const R = JSON.parse(readFileSync(join(here, '..', 'review', 'r5-numbers.json'), 'utf8'));

const OWN = {
  refresh: { v: 16.7, what: 'one screen refresh at 60 Hz, ms' },
  hz: { v: 60, what: "the screen's refresh rate, Hz" },
  stillWindow: { v: 200, what: 'Firefox shows a picture at once only when the page has painted nothing for about this long, ms (stage 93, M2 and M4; review r4, F5)' },
  sends: { v: 120, what: 'replies per run; the first is not counted' },
  'busy.browser': { v: 5, what: "a browser's reply was about this much sooner while another program kept one processor core busy, ms (stage 93, M7 against M1-M6; review r4, checked and fine)" },
  'mm.rooms': { v: 30074, what: 'rooms in the map MMapper had loaded (stage 93, M8)' },
  'ver.tt': { v: '2.02.61', what: 'tt++ version (tt++ -V)' },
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

const file = join(here, 'data-93.json');
const old = JSON.parse(readFileSync(file, 'utf8'));
const out = {
  _readme: [
    'The ONE data file of the latency report (public/latency.html) and its charts. Do not edit the numbers by hand:',
    'they come from the method review, notes/research/latency/review/r5-numbers.json, by transfer-r5.mjs beside this file.',
    'Build the page: node notes/research/latency/page/build-latency-page.mjs',
    "m: reply arrived at the machine -> the window's picture with the text handed to the compositor, ms. typ = median,",
    '   p90 = the slowest tenth; each [lowest run, highest run]. Balanced power profile, machine at rest, unless the key says perf.',
    '   Terminals: <tt|mudlet>.<direct|mm|bal|perf>.<text|room>.<own|cmd>  (mm = through MMapper; bal, perf = direct, by power profile).',
    '   MUME Cockpit: <ff|ffs|cr>.<off|clear|rain|blink|stones|nomap|before|bal|perf>.<text|map>.<own|cmd>  (ffs = layout.frame_rate 0).',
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
  compare: R.compare,
};
delete out.meta.version;
delete out.meta.includeChart4;
writeFileSync(file, `${JSON.stringify(out, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]')}\n`);
console.log(`data-93.json: ${Object.keys(m).length} measurements, ${Object.keys(R.weather).length} weather states, ${R.compare.length} comparisons, ${Object.keys(facts).length} facts`);
