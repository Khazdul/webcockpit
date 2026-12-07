// n98: the night's placeholder spells (a shooting star at 60 fps, then PAGE_HOLD_MS at 12 fps on the
// placeholders). A commit whose damage is the content area only ("C", 0,170,...) is taken as a placeholder
// picture; a whole-window one ("W") as a page-path picture or the text. Per run: each spell's span (first to
// last C commit), its 60 fps part (C gaps < 25 ms), and the sends in each part with their rule-W times.
import fs from 'node:fs';
import { perSend, q, kind } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const S = process.env.HOME + '/.cache/webcockpit-latency/s97';
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
for (const sky of (process.env.SKIES ?? 'night').split(',')) for (const sc of ['u', 'c']) for (const b of ['m41-p-r1', 'm41-p-r2']) {
  const d = JSON.parse(fs.readFileSync(`${S}/${b}/${b}_r${b.slice(-1)}_firefox0_${sc}_${sky}.json`, 'utf8'));
  const main = d.all.filter((x) => x[1] === d.main).map((x) => [x[0], kind(x)]);
  const C = main.filter((x) => x[1] === 'C').map((x) => x[0]);
  const spells = [];
  for (const t of C) { const s = spells.at(-1); if (s && t - s.end < 300) { s.end = t; s.ts.push(t); } else spells.push({ start: t, end: t, ts: [t] }); }
  const ps = perSend(d).map((s) => { const w = s.cs.find((x) => x[0] >= s.dout + 3.6 && x[2] === 'W'); return { i: s.i, t: s.t, W: w ? w[0] : NaN }; });
  const t0 = d.sends[0];
  const out = [];
  for (const s of spells) {
    if (s.ts.length < 3) continue;
    let fastEnd = s.start; for (let j = 1; j < s.ts.length; j++) if (s.ts[j] - s.ts[j - 1] < 25) fastEnd = s.ts[j];
    const inFast = ps.filter((p) => p.t >= s.start - 5 && p.t < fastEnd), inHold = ps.filter((p) => p.t >= fastEnd && p.t < s.end + 5);
    out.push(`[${((s.start - t0) / 1000).toFixed(1)} s: 60fps ${f1(fastEnd - s.start)} ms, hold ${f1(s.end - fastEnd)} ms; sends fast ${inFast.map((p) => p.i + ':' + f1(p.W)).join(',')}; hold ${inHold.map((p) => p.i + ':' + f1(p.W)).join(',')}]`);
  }
  console.log(b, sc, sky, 'run', ((d.sends.at(-1) - t0) / 1000).toFixed(1), 's', out.join(' '));
}
