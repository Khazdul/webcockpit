// M38: one row per run of glass-97.sh blocks: the glass metrics (glass-metrics.mjs) beside the bench's cost lines.
//   node glass-table.mjs <block.txt ...>     (the series' result files; dumps in the directory of the same name)
import fs from 'node:fs';
import path from 'node:path';
import { analyse } from './glass-metrics.mjs';

const rows = [];
for (const f of process.argv.slice(2)) {
  const txt = fs.readFileSync(f, 'utf8');
  const dir = f.replace(/\.txt$/, '');
  for (const part of txt.split('\n## ').slice(1)) {
    const label = part.split('\n')[0];
    const name = label.replace(/[ /]/g, '_');
    const cost = (ph) => { const m = part.match(new RegExp(`cost ${ph} +\\d+ s: package ([\\d.]+) W.*?client CPU ([\\d.]+) %  pictures ([\\d.]+)`)); return m ? m.slice(1).map(Number) : [NaN, NaN, NaN]; };
    const clock = (part.match(/verify\(end\)=.*?"balClock":"?([a-z]+|null)/) ?? [])[1] ?? '?';
    const invalid = (part.match(/# INVALID[^\n]*/g) ?? []).join('; ');
    const g = path.join(dir, `${name}.glass.txt`);
    const a = fs.existsSync(g) ? analyse(fs.readFileSync(g, 'utf8'), 'm') : null;
    const c = fs.existsSync(g) ? analyse(fs.readFileSync(g, 'utf8'), 'c') : null;
    const [ws, cpus, pics] = cost('sends'), [wi, , picsI] = cost('idle');
    const st = part.match(/bat=(\S+) profile=(\S+)/);
    rows.push({ label, clock, bat: st?.[1], profile: st?.[2], ws, cpus, pics, wi, picsI, a, c, invalid });
  }
}
const f = (v, d = 1) => (v === undefined || Number.isNaN(v) ? '–' : v.toFixed(d));
console.log('run | clock | W sends | CPU % | pics/s | W idle(rec) | n | bad % (still/double) | cv | new/s | pace cv | lag p50/p90 ms | cyan bad % | repeats % | bat/profile');
for (const r of rows) {
  const a = r.a, c = r.c;
  console.log(`${r.label} | ${r.clock} | ${f(r.ws)} | ${f(r.cpus, 0)} | ${f(r.pics, 0)} | ${f(r.wi)} | ${a?.n ?? '–'} | ${a ? `${f(100 * a.bad)} (${a.still}/${a.dbl})` : '–'} | ${a ? f(a.cv, 2) : '–'} | ${a ? f(a.glassFps, 0) : '–'} | ${a ? f(a.paceCv, 2) : '–'} | ${a ? `${f(a.lag50)}/${f(a.lag90)}` : '–'} | ${c ? f(100 * c.bad) : '–'} | ${a ? f(100 * a.repeatShare) : '–'} | ${r.bat}/${r.profile}${r.invalid ? ' | ' + r.invalid : ''}`);
}
