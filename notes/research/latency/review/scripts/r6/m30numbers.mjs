// Stage 95, M30: the numbers the latency report may take for the built change (ADR 0194) against main. Reads the
// four ABBA invocations m30-m-r1, m30-f-r1, m30-f-r2, m30-m-r2 under ~/.cache/webcockpit-latency/s95/ and writes
// a JSON beside review/r6-method.md. Rules (review r5 F1, r6 F1/F3): default Firefox and `frame_rate` 0 by rule W
// (the first whole-window commit >= the output's DOM mark + 3.6 ms; on the page path and with the weather off it
// equals S3), Chromium by S3 (+3.8 ms), terminals by T. Per key: [lowest run, highest run] of the run medians and of
// the run slow tenths, package watts and CPU during the sends, and the pooled median / slow tenth over the runs.
//   node m30numbers.mjs [out.json]
import fs from 'node:fs';
import { parse, phase, pick, q, runNames, summarise } from './lib.mjs';

const out = process.argv[2] ?? new URL('../../r6-numbers.json', import.meta.url).pathname;
const blocks = ['m30-m-r1', 'm30-f-r1', 'm30-f-r2', 'm30-m-r2'];
const cells = new Map();
for (const block of blocks) {
  const build = block.split('-')[1] === 'm' ? 'main' : 'built';
  for (const name of runNames(block)) {
    const r = summarise(block, name), p = parse(name);
    if (!r.ss) continue;
    const isFf = r.mode === 'firefox', br = !!r.d.marks;
    const rule = !br ? 'T' : isFf ? 'W' : 'S3';
    const vals = r.ss.map((s) => (rule === 'T' ? pick(s, 'T') : rule === 'W' ? pick(s, 'W', 3.6) : pick(s, 'S', 3.8))?.t ?? NaN);
    const nocommit = r.ss.filter((s) => !s.cs.length).length / r.ss.length;
    if (nocommit > 0.05) { console.error(`skip (invalid, ${(nocommit * 100).toFixed(0)} % without a commit): ${block}/${name}`); continue; }
    const client = p.client === 'kitty' ? 'tt++ via MMapper' : p.client === 'firefox0' ? 'firefox frame_rate 0' : p.client;
    const key = p.client === 'kitty' ? `${client}|${p.scene}` : `${client}|${p.scene}|${p.sky}|${p.state === 'wxoff' ? 'weather off' : 'weather on'}|${build}`;
    const c = cells.get(key) ?? { rule, runs: [], all: [] };
    const ph = phase(r.d);
    c.runs.push({ block, med: q(vals, 0.5), p90: q(vals, 0.9), W: ph.W, cpu: ph.cpu, sky: r.x95?.sky ?? null, path: r.x95?.path ?? null, pageFrames: r.x95?.pageFrames ?? null, frames: r.wx?.frames ?? null });
    c.all.push(...vals);
    cells.set(key, c);
  }
}
const rng = (a) => { const v = a.filter(Number.isFinite); return v.length ? [Math.min(...v), Math.max(...v)].map((x) => +x.toFixed(1)) : null; };
const res = {
  _readme: [
    'Stage 95, M30: the built change (ADR 0194, branch feat/95-weather-frames; build s95/dist-f95) against main (s95/dist-m95); the two builds differ only by the change (each has the same bench-only commit for the seeded sky).',
    'key: client | scene (u unprompted text, c after a typed command) | sky (quiet: settled day at 3 fps; busy: a flock always, 60 fps; mixed: 8 s flock, 12 s none; off) | weather | build (main or built).',
    'rule: W for Firefox (review r5 F1; on the page path and with the weather off it equals S3), S3 for Chromium (review r6 F1: never T on a sky that draws), T for terminals. med and p90: [lowest run, highest run], ms from the reply\'s arrival to the commit with the text. pooled: [median, p90] over all replies of the runs. W: package watts during the sends.',
    'Balanced profile, machine at rest, on mains, unlocked; two runs a cell in ABBA order by build. Runs with more than 5 % of sends without a commit are left out (listed on stderr when made).',
  ],
  m: {},
};
for (const [k, c] of [...cells].sort()) {
  res.m[k] = { rule: c.rule, n: c.runs.length, med: rng(c.runs.map((r) => r.med)), p90: rng(c.runs.map((r) => r.p90)), pooled: [+q(c.all, 0.5).toFixed(1), +q(c.all, 0.9).toFixed(1)], W: rng(c.runs.map((r) => r.W)), cpu: rng(c.runs.map((r) => r.cpu)), path: [...new Set(c.runs.map((r) => r.path))] };
}
fs.writeFileSync(out, JSON.stringify(res, null, 1) + '\n');
for (const [k, v] of Object.entries(res.m)) console.log(`${k.padEnd(58)} ${v.rule.padEnd(2)} n${v.n} med ${JSON.stringify(v.med)} p90 ${JSON.stringify(v.p90)} pooled ${JSON.stringify(v.pooled)} W ${JSON.stringify(v.W)} ${v.path.join('/')}`);
console.log(`written ${out}`);
