// Stage 107, M71: the desktop app beside powwow and tt++ through MMapper (series-107-m71.sh), reduced to one numbers file
// in the shape of review/m69-numbers.json, which the report builder's adapter reads (runs[], cells, chart part).
//   node notes/research/latency/m71-numbers.mjs [--json review/m71-numbers.json] [--plan <plan file>]
// Per send (the first of a run dropped): the terminals' first commit after it (as m69-numbers.mjs); the app's first commit
// after it that brings game text (--marks). A reply without one before the next send counts as missing. Per run the
// median and the slow tenth (p90); a cell has the means of its runs'. A run with an INVALID or STOP remark is in no cell.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { q } from './review/scripts/r5/lib.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const S = process.env.S107 ?? path.join(os.homedir(), '.cache/webcockpit-latency/s107');
const opt = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const planFile = opt('--plan') ?? path.join(S, 'series-m71.plan');
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const CLIENT = { app: 'desktop', powwow: 'powwow', kitty: 'tt++' };
const RAPL_RANGE = 262143.32885;
const runs = [];
for (const l of fs.readFileSync(planFile, 'utf8').split('\n').filter(Boolean)) {
  const [block, profile] = l.split('\t');
  const file = path.join(S, `${block}.txt`);
  if (!fs.existsSync(file)) { console.log(`no ${block} yet`); continue; }
  let cur = null, date = null, start = null;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(line)) { start = line.slice(2, 10); continue; }
    if (/^# \S+ start /.test(line)) { date ??= fs.statSync(file).mtime.toISOString().slice(0, 10); continue; }
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)\.([uc])$/);
    if (h) {
      const where = h[4], app = h[3] === 'app';
      cur = { block, profile, round: Number(h[2]), name: line.slice(3).trim().replace(/[ /]/g, '_'), start, part: 'chart', client: CLIENT[h[3]], scene: h[5], ...(app && where !== 'mmapper' ? { sky: where } : { sky: null, route: where }), n: 0, sends: 0, median: null, slowTenth: null, invalid: [] };
      runs.push(cur);
    } else if (cur && /^# (INVALID|STOP)/.test(line)) cur.invalid.push(line.slice(2));
  }
  for (const r of runs.filter((x) => x.block === block)) {
    const f = path.join(S, block, `${r.name}.json`);
    if (!fs.existsSync(f)) { r.invalid.push('INVALID: no dump'); continue; }
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    r.date = new Date(fs.statSync(f).mtime.getTime()).toLocaleDateString('sv-SE');
    const from = r.client === 'desktop' ? d.textCommits ?? [] : d.commits;
    const lat = d.sends.slice(1).map((s, i) => { const t = from.find((x) => x >= s); return t < (d.sends[i + 2] ?? d.end) ? t - s : NaN; }).filter(Number.isFinite);
    r.sends = d.sends.length - 1; r.n = lat.length; r.median = r2(q(lat, 0.5)); r.slowTenth = r2(q(lat, 0.9));
    const [a, b] = d.costs.sends, s = (b.t - a.t) / 1000;
    let e = b.e.package - a.e.package; if (e < 0) e += RAPL_RANGE;
    r.packageW = r2(e / s); r.clientCpuPct = r2(((b.cpu - a.cpu) / s) * 100);
    const kw = d.sends.map((_, i) => (d.enter?.[i] != null && d.injects?.[i] ? d.injects[i][1] - d.enter[i] : NaN)).slice(1).filter(Number.isFinite);
    r.keyToWire = kw.length ? r2(q(kw, 0.5)) : null;
    if (d.mmapper) r.mmapper = { version: d.mmapper.version, xml: d.mmapper.xml, gmcp: d.mmapper.gmcp };
    if (r.n < r.sends * 0.95) r.invalid.push(`INVALID: only ${r.n} of ${r.sends} sends have a picture`);
  }
}
const cells = {};
for (const r of runs.filter((x) => !x.invalid.length)) {
  const c = ((cells[r.profile] ??= {})[`${r.client} ${r.sky ?? r.route} ${r.scene}`] ??= { medians: [], slowTenths: [], packageW: [] });
  c.medians.push(r.median); c.slowTenths.push(r.slowTenth); c.packageW.push(r.packageW);
}
const m69 = JSON.parse(fs.readFileSync(path.join(here, 'review/m69-numbers.json'), 'utf8')).cells;
for (const [p, cs] of Object.entries(cells)) {
  console.log(`\n${p}: mean of run medians (runs) / slow tenths (runs) | W | runs | M69`);
  for (const [k, c] of Object.entries(cs).sort()) {
    c.runs = c.medians.length; c.median = r2(mean(c.medians)); c.slowTenth = r2(mean(c.slowTenths)); c.watts = r2(mean(c.packageW));
    const o = m69[p]?.[k];
    console.log(`  ${k.padEnd(22)} ${c.median.toFixed(2)} (${c.medians.join(' ')}) / ${c.slowTenth.toFixed(2)} (${c.slowTenths.join(' ')}) | ${c.watts} | ${c.runs}${o ? ` | ${o.median} / ${o.slowTenth}` : ''}`);
  }
}
const bad = runs.filter((r) => r.invalid.length);
console.log(`\n${runs.length} runs, ${bad.length} left out; most replies missing in a counted run: ${Math.max(...runs.filter((r) => !r.invalid.length).map((r) => r.sends - r.n))}`);
for (const r of bad) console.log(`- ${r.name}: ${r.invalid.join(' | ').slice(0, 300)}`);
const out = opt('--json');
if (out) fs.writeFileSync(out, JSON.stringify({ series: 'M71, stage 107: the desktop app 0.1.0 beside powwow and tt++ through MMapper', made: new Date().toISOString(), build: 'native-v0.1.0', dates: [...new Set(runs.map((r) => r.date).filter(Boolean))].join(', '), units: 'ms after the server sends', cells, runs }, null, 1) + '\n');
