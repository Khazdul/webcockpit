// The trials as a Markdown table, from the raw files: every phase measured, and every run given up for heat.
//   node table.mjs > trials.md
import fs from 'node:fs';
import path from 'node:path';
import { OUT } from './spin.mjs';
const lines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const sum = lines(path.join(OUT, 'summary.jsonl'));
console.log('| run (UTC) | scenario: phase | `frame_rate` | s | main process % median (min-max) | tab processes % | W | max C | busiest threads |\n|---|---|---|---|---|---|---|---|---|');
for (const f of fs.readdirSync(OUT).filter((x) => x !== 'summary.jsonl').sort()) {
  const id = f.replace('.jsonl', ''), rows = lines(path.join(OUT, f)), mine = sum.filter((s) => s.id === id);
  for (const s of mine) {
    const m = rows.filter((r) => r.phase === s.phase).map((r) => r.main).sort((a, b) => a - b);
    console.log(`| ${id.slice(0, 11)} | ${s.scenario}: ${s.phase} | ${s.fr} | ${s.n} | ${m[Math.floor(m.length / 2)] ?? '-'} (${s.min}-${s.max}) | ${s.tabs} | ${s.W} | ${s.C} | ${Object.entries(s.thr).filter(([, v]) => v > 4).slice(0, 6).map(([k, v]) => `${k.replace(/\|/g, '')} ${v}`).join(', ') || '-'} |`);
  }
  const last = rows.at(-1); if (rows.some((r) => r.C >= 95)) console.log(`| ${id.slice(0, 11)} | ${id.replace(/^\d+-\d*-?/, '')}: **given up for heat** after ${last?.t} s (in "${last?.phase}") | | | ${last?.main} | ${last?.tabs} | ${last?.W} | ${last?.C} | |`);
}
